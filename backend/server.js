const express = require('express');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');
const { Server } = require('socket.io');
const { openDrivers } = require('./drivers');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const { serverConfig, securityHeaders } = require('./security');

const { openCatalog } = require('./catalog');
function normalize(data, routes = require('../mobile/src/route').routes) {
  if (!routes.some((r) => r.busId === data?.busId && r.number === data.route)) return null;
  const { latitude, longitude, speed, heading } = data;
  if (
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180
  )
    return null;

  return {
    busId: data.busId,
    route: data.route,
    latitude,
    longitude,
    speed: Number.isFinite(speed) && speed >= 0 ? speed : 0,
    heading: Number.isFinite(heading) && heading >= 0 && heading < 360 ? heading : 0,
    timestamp: new Date().toISOString(),
  };
}

async function createTracker({
  origins = new Set(),
  tls,
  timeout = 45000,
  driverFile,
  sessionMs = 12 * 60 * 60 * 1000,
} = {}) {
  const accounts = openDrivers(driverFile);
  const admins = openDrivers(driverFile, true);
  const catalog = openCatalog(driverFile);
  const attempts = new Map();
  let pending = 0;
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  const server = tls ? https.createServer(tls, app) : http.createServer(app);
  const io = new Server(server, { cors: { origin: [...origins] }, maxHttpBufferSize: 16384 });
  // Cover polling and WebSocket upgrades. Native clients can omit Origin.
  io.engine.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin !== undefined && !origins.has(origin)) return next(new Error('Origin denied'));
    next();
  });
  const feeds = new Map();
  app.get('/health', (_, res) => res.json({ ok: true, broadcasting: feeds.size > 0 }));
  app.use(express.static(path.resolve(__dirname, '../mobile/dist')));
  app.get('/admin', (_, res) => res.sendFile(path.resolve(__dirname, '../mobile/dist/index.html')));

  function release(socket) {
    const id = socket.data.busId;
    if (!id) return;
    clearTimeout(feeds.get(id).expiry);
    feeds.delete(id);
    delete socket.data.busId;
    io.emit('busStopped:' + id);
  }

  const sessions = new Map();
  function logout(socket) {
    sessions.delete(socket);
    release(socket);
  }
  function authorized(socket, admin = false) {
    const user = sessions.get(socket);
    if (!user) return false;
    if (user.until > Date.now() && (user.admin ? admins : accounts).active(user))
      return user.admin === admin;
    logout(socket);
    socket.emit(user.admin ? 'adminExpired' : 'driverExpired');
    return false;
  }
  const sweep = setInterval(() => {
    for (const socket of sessions.keys()) authorized(socket);
    for (const [ip, limit] of attempts) if (limit.until <= Date.now()) attempts.delete(ip);
  }, 2000);

  io.on('connection', (socket) => {
    socket.emit('routeCatalog', catalog.list());
    socket.on('manageRoutes', (data, ack) => {
      if (typeof ack !== 'function') return;
      if (!authorized(socket, true)) return ack({ error: 'Admin login required.', expired: true });
      try {
        const error = catalog.update(data);
        if (error) return ack({ error });
        if (data.action === 'remove') {
          const feed = feeds.get(data.busId);
          if (feed) release(feed.driver);
        }
        io.emit('routeCatalog', catalog.list());
        ack({ ok: true });
      } catch {
        ack({ error: 'Could not save routes. Please retry.' });
      }
    });
    let generation = 0;
    socket.on('driverLogout', () => {
      generation++;
      logout(socket);
    });
    async function login(admin, credentials, ack) {
      if (typeof ack !== 'function') return;
      const request = ++generation;
      logout(socket);
      const ip = socket.handshake.address;
      const now = Date.now();
      let limit = attempts.get(ip);
      if (!limit || limit.until <= now) {
        limit = { count: 0, until: now + 60000 };
        attempts.set(ip, limit);
      }
      if (limit.count >= 8 || pending >= 4)
        return ack({ error: 'Too many attempts. Try again in a minute.' });
      limit.count++;
      pending++;
      try {
        const store = admin ? admins : accounts;
        const user = await store.verify(credentials);
        if (!socket.connected || generation !== request) return;
        if (!store.active(user))
          return ack({
            error: admin ? 'Invalid admin ID or password.' : 'Invalid driver ID or password.',
          });
        limit.count--;
        sessions.set(socket, { ...user, admin, until: Date.now() + (admin ? 1800000 : sessionMs) });
        ack({ ok: true, id: user.id, ...(admin && { drivers: accounts.list() }) });
      } catch {
        ack({ error: 'Login unavailable. Try again.' });
      } finally {
        pending--;
      }
    }
    socket.on('driverLogin', (data, ack) => login(false, data, ack));
    socket.on('adminLogin', (data, ack) => login(true, data, ack));
    socket.on('adminLogout', () => {
      generation++;
      logout(socket);
    });
    let adding = false;
    socket.on('manageDrivers', async (data, ack) => {
      if (typeof ack !== 'function') return;
      if (!authorized(socket, true)) return ack({ error: 'Admin login required.', expired: true });
      const current = sessions.get(socket);
      const { action, id } = data || {};
      if (adding) return ack({ error: 'Please wait for the current request.' });
      if (action === 'add') {
        if (pending >= 4) return ack({ error: 'Server busy. Try again shortly.' });
        adding = true;
        pending++;
        try {
          const password = await accounts.add(
            id,
            () => sessions.get(socket) === current && authorized(socket, true),
          );
          ack({ drivers: accounts.list(), password, id });
        } catch (err) {
          ack({
            error:
              err.message.startsWith('Use 3') || err.message === 'This ID already exists.'
                ? err.message
                : 'Could not add driver.',
          });
        } finally {
          adding = false;
          pending--;
        }
        return;
      }
      if (action === 'remove') {
        if (!accounts.revoke(id))
          return ack({ error: 'Driver no longer exists.', drivers: accounts.list() });
        for (const [client, user] of sessions) {
          if (!user.admin && user.id === id) authorized(client);
        }
      } else if (action !== 'list') return ack({ error: 'Unknown action.' });
      ack({ drivers: accounts.list() });
    });
    for (const [id, feed] of feeds) socket.emit('busLocation:' + id, feed.record);
    socket.on('updateLocation', (data, ack) => {
      const reply = (result) => typeof ack === 'function' && ack(result);
      if (!authorized(socket)) return reply({ error: 'Driver login required.' });
      const record = normalize(data, catalog.list());
      if (!record) return reply({ error: 'Invalid location or route.' });
      const id = record.busId;
      const feed = feeds.get(id);
      if (feed && feed.driver !== socket) return reply({ error: id + ' already has a driver.' });
      if (socket.data.busId && socket.data.busId !== id)
        return reply({ error: 'Stop sharing before changing routes.' });
      socket.data.busId = id;
      clearTimeout(feed?.expiry);
      feeds.set(id, { driver: socket, record, expiry: setTimeout(() => release(socket), timeout) });
      io.emit('busLocation:' + id, record);
      reply({ ok: true });
    });
    socket.on('stopTracking', () => release(socket));
    socket.on('disconnect', () => logout(socket));
  });

  return {
    server,
    async close() {
      clearInterval(sweep);
      for (const feed of feeds.values()) clearTimeout(feed.expiry);
      await io.close();
      accounts.close();
      admins.close();
      catalog.close();
    },
  };
}

if (require.main === module) {
  serverConfig(process.env)
    .then(async ({ port, host, ...options }) => {
      const { server } = await createTracker(options);
      server.listen(port, host, () =>
        console.log(
          `Busline listening on ${host}:${port} (${options.tls ? 'HTTPS' : 'local HTTP'})`,
        ),
      );
    })
    .catch((error) => {
      console.error('Cannot start Busline:', error.message);
      process.exitCode = 1;
    });
}

module.exports = { createTracker, normalize };
