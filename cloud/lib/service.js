const { randomBytes, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const { updateRoutes } = require('../generated/routeRules');
const initial = require('../generated/routes.json');
const validId = /^[a-z0-9_-]{3,32}$/;
const digest = value => createHash('sha256').update(value).digest('hex');
const failure = error => ({ error });
const gpsKey = key => 'gps-' + key;
const gpsTTL = 45;

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const bytes = await derive(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 67108864 });
  return salt + '.' + bytes.toString('hex');
}

function newState() {
  return { items: initial, next: initial.length + 1, version: 1, drivers: [], sessions: [] };
}

async function handle(request, token, { load, save, cache, ip, adminHash }) {
  const { event, version } = request;
  const data = request.data || {};
  const login = event === 'adminLogin' || event === 'driverLogin';
  if (login) {
    const limitKey = 'login-' + digest(ip);
    const attempts = (await cache.get(limitKey)) || 0;
    if (attempts >= 12) return failure('Too many attempts. Wait one minute.');
    await cache.set(limitKey, attempts + 1, { ttl: 60 });
  }
  if (!token && !login && event !== 'snapshot') return failure('Sign in first.');
  const state = await load(event === 'snapshot');
  state.sessions = state.sessions.filter(s => s.until > Date.now());
  const key = token && digest(token);
  const session = state.sessions.find(s => s.key === key);
  const drivers = () => state.drivers.map(d => d.id).sort();
  const catalog = () => ({ ok: true, version: state.version, catalog: state.items });
  async function fix(s) {
    if (!s.busId) return null;
    const point = await cache.get(gpsKey(s.key));
    if (point?.busId === s.busId && Date.now() - Date.parse(point.timestamp) < gpsTTL * 1000)
      return point;
    return null;
  }
  if (event === 'snapshot') {
    const feeds = (await Promise.all(state.sessions.map(fix))).filter(Boolean);
    return { ok: true, version: state.version, feeds, expired: !!token && !session,
      ...(version !== state.version && catalog()) };
  }
  if (login) {
    const { id, password } = data;
    const admin = event === 'adminLogin';
    if (typeof id !== 'string' || !validId.test(id) || typeof password !== 'string' ||
        !password.length || password.length > 128) return failure('Invalid ID or password.');
    const stored = admin ? (id === 'dispatcher' && adminHash) : state.drivers.find(d => d.id === id)?.hash;
    const actual = await hashPassword(password, stored ? stored.split('.')[0] : undefined);
    if (!stored || stored.length !== actual.length ||
        !timingSafeEqual(Buffer.from(actual), Buffer.from(stored))) return failure('Invalid ID or password.');
    const secret = randomBytes(32).toString('hex');
    const until = Date.now() + (admin ? 30 : 720) * 60000;
    state.sessions.push({ key: digest(secret), id, admin, until });
    await save(state);
    return { ok: true, id, token: secret, ...(admin && { drivers: drivers() }) };
  }
  if (!session) return { expired: true, error: 'Sign in again.' };
  if (event === 'driverLogout' || event === 'adminLogout') {
    state.sessions = state.sessions.filter(s => s !== session);
    await save(state);
    if (session.busId) await cache.delete(gpsKey(key));
    return { ok: true };
  }
  if (session.admin && event === 'manageDrivers') {
    const { action, id } = data;
    if (action === 'list') return { ok: true, drivers: drivers() };
    if (typeof id !== 'string' || !validId.test(id) || id === 'dispatcher')
      return failure('Choose a different driver ID.');
    const exists = drivers().includes(id);
    let password;
    if (action === 'add') {
      if (exists) return failure('Driver already exists.');
      password = randomBytes(15).toString('base64url');
      state.drivers.push({ id, hash: await hashPassword(password) });
    } else if (action === 'remove') {
      if (!exists) return failure('Driver not found.');
      state.drivers = state.drivers.filter(d => d.id !== id);
      state.sessions = state.sessions.filter(s => s.admin || s.id !== id);
    } else return failure('Unknown action.');
    await save(state);
    return { ok: true, id, password, drivers: drivers() };
  }
  if (session.admin && event === 'manageRoutes') {
    const error = updateRoutes(state, data, (items, next = state.next) => {
      state.items = items;
      state.next = next;
      state.version++;
      for (const s of state.sessions) {
        if (s.busId && !items.some(r => r.busId === s.busId)) delete s.busId;
      }
    });
    if (error) return failure(error);
    await save(state);
    return catalog();
  }
  if (!session.admin && event === 'stopTracking') {
    await cache.delete(gpsKey(key));
    if (session.busId) {
      delete session.busId;
      await save(state);
    }
    return { ok: true };
  }
  if (!session.admin && event === 'updateLocation') {
    const { busId, route, latitude, longitude, speed, heading } = data;
    if (!state.items.some(r => r.busId === busId && r.number === route) ||
        !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) || Math.abs(longitude) > 180)
      return failure('Invalid location or route.');
    if (session.busId && session.busId !== busId)
      return failure('Stop sharing before changing routes.');
    if (!session.busId) {
      const previous = state.sessions.find(s => s.busId === busId);
      if (previous && await fix(previous)) return failure('This bus already has a driver.');
      if (previous) delete previous.busId;
      session.busId = busId;
      await save(state);
    }
    const point = { busId, route, latitude, longitude, timestamp: new Date().toISOString(),
      speed: Number.isFinite(speed) && speed >= 0 ? speed : 0,
      heading: Number.isFinite(heading) && heading >= 0 && heading < 360 ? heading : 0 };
    await cache.set(gpsKey(key), point, { ttl: gpsTTL });
    return { ok: true };
  }
  return failure('Access denied.');
}

module.exports = { handle, hashPassword, newState };
