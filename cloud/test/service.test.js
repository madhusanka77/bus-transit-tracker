const test = require('node:test');
const assert = require('node:assert/strict');
const { handle, hashPassword, newState } = require('../lib/service');

async function setup() {
  const cache = new Map();
  let state = newState();
  const password = require('node:crypto').randomUUID();
  const deps = {
    cache, ip: 'test', adminHash: await hashPassword(password),
    load: async () => structuredClone(state),
    save: async value => { state = value; },
  };
  const call = (event, data, token) => handle({ event, data }, token, deps);
  const admin = await call('adminLogin', { id: 'dispatcher', password });
  assert.ok(admin.token);
  return { call, cache, admin: admin.token, read: () => state };
}

test('GPS ownership, expiry, access revocation and credential privacy', async () => {
  const { call, cache, admin, read } = await setup();
  const { busId, number } = read().items[0];
  const point = { busId, route: number, latitude: 6.91, longitude: 79.86 };
  assert.ok((await call('updateLocation', point)).error);
  assert.ok((await call('updateLocation', point, admin)).error);
  const created = await call('manageDrivers', { action: 'add', id: 'testing' }, admin);
  assert.ok(created.password);
  const { token } = await call('driverLogin', created);
  assert.ok(token);
  assert.ok((await call('manageDrivers', { action: 'list' }, token)).error);
  assert.ok((await call('updateLocation', { ...point, latitude: null }, token)).error);
  assert.ok((await call('updateLocation', point, token)).ok);
  const other = await call('driverLogin', created);
  assert.ok((await call('updateLocation', point, other.token)).error);
  const snapshot = await call('snapshot');
  assert.equal(snapshot.feeds.length, 1);
  assert.doesNotMatch(JSON.stringify(snapshot), /testing|sessions|drivers|hash/);
  assert.ok(!JSON.stringify(read()).includes(created.password));
  assert.ok(!JSON.stringify(read()).includes(token));
  for (const [key, value] of cache) if (key.startsWith('gps-')) value.timestamp = new Date(0).toISOString();
  assert.equal((await call('snapshot')).feeds.length, 0);
  assert.ok((await call('updateLocation', point, other.token)).ok);
  assert.ok((await call('stopTracking', null, other.token)).ok);
  assert.equal((await call('snapshot')).feeds.length, 0);
  assert.ok((await call('updateLocation', point, token)).ok);
  await call('manageDrivers', { action: 'remove', id: 'testing' }, admin);
  assert.ok((await call('updateLocation', point, token)).expired);
  assert.equal((await call('snapshot')).feeds.length, 0);
});

test('only an active administrator can add or remove directions', async () => {
  const { call, admin, read } = await setup();
  const { stops } = read().items[0];
  const data = { action: 'add', number: 'T1', both: true, stops: [stops[0], stops.at(-1)] };
  assert.ok((await call('manageRoutes', data)).error);
  const added = await call('manageRoutes', data, admin);
  assert.equal(added.catalog.length, 26);
  assert.equal(added.catalog.at(-1).stops[0].name, stops.at(-1).name);
  const remove = { action: 'remove', busId: added.catalog.at(-1).busId };
  assert.equal((await call('manageRoutes', remove, admin)).catalog.length, 25);
  await call('adminLogout', null, admin);
  assert.ok((await call('manageRoutes', data, admin)).expired);
});
