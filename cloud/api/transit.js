const { get, put, del } = require('@vercel/blob');
const { getCache } = require('@vercel/functions');
const { handle, newState } = require('../lib/service');
const file = 'busline/state.json';

module.exports = async function transit(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method === 'GET') return res.json({ ok: true });
  if (req.method !== 'POST') return res.status(405).end();
  const { origin, host, authorization } = req.headers;
  if (origin && origin !== 'https://' + host) return res.status(403).end();
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''))
    return res.status(415).end();
  if (!req.body || typeof req.body.event !== 'string') return res.status(400).end();
  if (Buffer.byteLength(JSON.stringify(req.body)) > 24000) return res.status(413).end();
  const token = /^Bearer ([a-f0-9]{64})$/.exec(authorization || '')?.[1];
  const ip = req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || 'unknown';
  const cache = getCache({ namespace: 'busline' });
  let revision;
  async function read() {
    const record = await get(file, { access: 'private', useCache: false });
    return record ? await new Response(record.stream).json() : newState();
  }
  async function load(snapshot) {
    // Only public reads use a short-lived projection. Mutations always check Blob.
    if (snapshot) {
      const recent = await cache.get('snapshot');
      if (recent) return recent;
    }
    const state = await read();
    revision = state.revision || 0;
    if (snapshot) {
      const { items, version, sessions } = state;
      await cache.set('snapshot', { items, version, sessions }, { ttl: 12 });
    }
    return state;
  }
  async function save(state) {
    // Only one request can claim the next revision. Re-read under the
    // claim so even a delayed request cannot replace newer account data.
    const claim = 'busline/write-' + revision + '.json';
    const options = { access: 'private', addRandomSuffix: false, contentType: 'application/json' };
    try {
      await put(claim, '{}', { ...options, allowOverwrite: false });
    } catch (error) {
      if (/already exists/i.test(error.message)) throw new Conflict();
      throw error;
    }
    try {
      if (((await read()).revision || 0) !== revision) throw new Conflict();
      state.revision = revision + 1;
      await put(file, JSON.stringify(state), { ...options, allowOverwrite: true });
      await cache.delete('snapshot');
    } finally {
      await del(claim);
    }
  }
  try {
    const result = await handle(req.body, token, {
      load, save, cache, ip, adminHash: process.env.BUSLINE_ADMIN_HASH,
    });
    return res.json(result);
  } catch (error) {
    const type = error.constructor.name;
    if (error instanceof Conflict)
      return res.json({ error: 'Another update just arrived. Please retry.' });
    console.error('Transit service failure', type, error.code,
      String(error.message).replace(/[a-z0-9_-]{16,}/gi, '[redacted]').slice(0, 170));
    return res.status(503).json({ error: 'Service temporarily unavailable.' });
  }
};

class Conflict extends Error {}
