const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { io } = require('socket.io-client');
const { createTracker } = require('../../backend/server');
const { openDrivers } = require('../../backend/drivers');

const fix = { busId: 'BUS-01', route: '177', latitude: 6.91, longitude: 79.91, speed: 8 };
const event = 'busLocation:BUS-01';
const stopped = 'busStopped:BUS-01';

test(
  'only admins can change routes and live removal survives restart',
  { timeout: 20000 },
  async (t) => {
    const { connect, login, driverFile } = await setup(t);
    const { openCatalog } = require('../../backend/catalog');
    const { fromCatalog } = require('../src/route');
    const admins = openDrivers(driverFile, true);
    const credentials = { id: 'dispatch', password: await admins.add('dispatch') };
    admins.close();
    const admin = connect(),
      driver = connect(),
      passenger = connect();
    const request = {
      action: 'add',
      number: 'TEST',
      both: true,
      stops: [
        { name: 'First', latitude: 6.91, longitude: 79.91 },
        { name: 'Second', latitude: 6.92, longitude: 79.92 },
      ],
    };
    assert.ok((await passenger.emitWithAck('manageRoutes', request)).error);
    await login(driver);
    assert.ok((await driver.emitWithAck('manageRoutes', request)).error);
    assert.ok((await admin.emitWithAck('adminLogin', credentials)).ok);
    const send = (data) => admin.emitWithAck('manageRoutes', data);
    assert.ok((await send({ ...request, stops: [] })).error);
    assert.ok((await send({ ...request, stops: [request.stops[0], null] })).error);
    assert.ok((await send({ ...request, number: '!' })).error);
    const added = once(passenger, 'routeCatalog');
    assert.ok((await send(request)).ok);
    const [list] = await added;
    const pair = list.filter((r) => r.number === request.number).map(fromCatalog);
    assert.equal(pair.length, 2);
    assert.equal(pair[1].stops[0].name, 'Second');
    assert.equal(pair[0].tripFor(pair[0].positionAt(0.1)).next, 1);
    assert.ok((await send(request)).error);
    const busId = pair[0].busId;
    const packet = { ...fix, route: request.number, busId };
    assert.ok((await driver.emitWithAck('updateLocation', packet)).ok);
    const ended = once(passenger, 'busStopped:' + busId);
    const updated = once(passenger, 'routeCatalog');
    assert.ok((await send({ action: 'remove', busId })).ok);
    await ended;
    const [remaining] = await updated;
    assert.ok(!remaining.some((r) => r.busId === busId));
    assert.ok(remaining.some((r) => r.busId === pair[1].busId));
    assert.ok((await driver.emitWithAck('updateLocation', packet)).error);
    assert.ok((await send({ action: 'remove', busId: 'BUS-01' })).ok);
    const reopened = openCatalog(driverFile);
    assert.deepEqual(
      reopened.list().map((r) => r.busId),
      remaining.map((r) => r.busId).filter((id) => id !== 'BUS-01'),
    );
    reopened.close();
  },
);

test('opposite directions can share and stop independently', { timeout: 20000 }, async (t) => {
  const { connect, login } = await setup(t);
  const out = connect(),
    back = connect();
  await login(out);
  await login(back);
  for (const [route, a, b] of [
    ['177', 'BUS-01', 'BUS-06'],
    ['138', 'BUS-02', 'BUS-04'],
    ['100', 'BUS-03', 'BUS-05'],
    ['120', 'BUS-07', 'BUS-08'],
    ['154', 'BUS-09', 'BUS-10'],
    ['170', 'BUS-11', 'BUS-12'],
    ['190', 'BUS-13', 'BUS-14'],
    ['135', 'BUS-15', 'BUS-16'],
    ['155', 'BUS-17', 'BUS-18'],
    ['163', 'BUS-19', 'BUS-20'],
    ['176', 'BUS-21', 'BUS-22'],
    ['178', 'BUS-23', 'BUS-24'],
  ]) {
    assert.ok((await out.emitWithAck('updateLocation', { ...fix, route, busId: a })).ok);
    assert.ok((await back.emitWithAck('updateLocation', { ...fix, route, busId: b })).ok);
    const rider = connect();
    const events = await Promise.all([a, b].map((id) => once(rider, 'busLocation:' + id)));
    assert.deepEqual(
      events.map(([point]) => point.busId),
      [a, b],
    );
    const ended = once(rider, 'busStopped:' + a);
    out.emit('stopTracking');
    await ended;
    assert.ok((await out.emitWithAck('updateLocation', { ...fix, route, busId: b })).error);
    const returned = once(rider, 'busStopped:' + b);
    back.emit('stopTracking');
    await returned;
  }
});

test(
  'routes have independent live feeds and reject mismatched IDs',
  { timeout: 20000 },
  async (t) => {
    const { connect, login } = await setup(t);
    const a = connect(),
      b = connect();
    await login(a);
    await login(b);
    const homagama = { ...fix, busId: 'BUS-02', route: '138' };
    const moratuwa = { ...fix, busId: 'BUS-03', route: '100' };
    assert.ok((await a.emitWithAck('updateLocation', { ...homagama, route: '100' })).error);
    assert.ok((await a.emitWithAck('updateLocation', homagama)).ok);
    assert.ok((await a.emitWithAck('updateLocation', moratuwa)).error);
    assert.ok((await b.emitWithAck('updateLocation', moratuwa)).ok);
    const rider = connect();
    const [first, second] = await Promise.all([
      once(rider, 'busLocation:BUS-02'),
      once(rider, 'busLocation:BUS-03'),
    ]);
    assert.equal(first[0].route, '138');
    assert.equal(second[0].route, '100');
    const end = once(rider, 'busStopped:BUS-02');
    a.emit('stopTracking');
    await end;
    assert.ok((await a.emitWithAck('updateLocation', moratuwa)).error);
    assert.ok((await a.emitWithAck('updateLocation', fix)).ok);
  },
);

async function setup(t, timeout) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'busline-'));
  const file = path.join(dir, 'location_history.json');
  const driverFile = path.join(dir, 'accounts.sqlite');
  const admin = openDrivers(driverFile);
  const credentials = { id: 'test01', password: await admin.add('test01') };
  const tracker = await createTracker({
    timeout,
    driverFile,
    origins: new Set(['https://bus.example']),
  });
  const server = tracker.server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const clients = [];
  const url = 'http://127.0.0.1:' + server.address().port;
  function connect(options = {}) {
    const client = io(url, { forceNew: true, reconnection: false, ...options });
    clients.push(client);
    return client;
  }
  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    clients.forEach((c) => c.disconnect());
    await tracker.close();
    admin.close();
  }
  t.after(async () => {
    await close();
    await fs.rm(dir, { recursive: true });
  });
  async function login(client) {
    assert.ok((await client.emitWithAck('driverLogin', credentials)).ok);
  }
  return { connect, file, close, login, admin, credentials, driverFile, url };
}

test('network access needs TLS and explicit origins', async () => {
  const { serverConfig } = require('../../backend/security');
  const local = await serverConfig({ PORT: '5050' });
  assert.equal(local.host, '127.0.0.1');
  assert.ok(local.origins.has('http://127.0.0.1:5050'));
  await assert.rejects(serverConfig({ NODE_ENV: 'production' }), /TLS/);
  await assert.rejects(serverConfig({ HOST: '0.0.0.0' }), /TLS/);
  await assert.rejects(serverConfig({ ALLOWED_ORIGINS: 'https://*.example' }), /exact HTTPS/);
});

test(
  'browser origins checked for both transports and sensitive paths stay private',
  { timeout: 20000 },
  async (t) => {
    const { connect, url } = await setup(t);
    for (const transport of ['polling', 'websocket']) {
      const client = (origin) =>
        connect({ transports: [transport], extraHeaders: { Origin: origin } });
      await once(client('https://bus.example'), 'connect');
      await once(client('https://untrusted.example'), 'connect_error');
    }
    const health = await fetch(url + '/health');
    assert.equal(health.headers.get('x-frame-options'), 'DENY');
    assert.equal(health.headers.get('x-powered-by'), null);
    for (const name of ['.env', 'drivers.sqlite', 'location_history.json']) {
      assert.equal((await fetch(url + '/' + name)).status, 404);
    }
  },
);

test('admin-only provisioning, live removal and sign out', { timeout: 20000 }, async (t) => {
  const { connect, login, credentials, driverFile } = await setup(t);
  const admins = openDrivers(driverFile, true);
  const root = { id: 'dispatcher', password: await admins.add('dispatcher') };
  admins.close();
  const operator = connect(),
    driver = connect();
  const manage = (action, id) => operator.emitWithAck('manageDrivers', { action, id });
  assert.ok((await manage('list')).error);
  await login(operator);
  assert.ok((await manage('add', 'forbidden')).error);
  assert.ok((await manage('remove', credentials.id)).error);
  assert.ok((await operator.emitWithAck('adminLogin', credentials)).error);
  assert.deepEqual((await operator.emitWithAck('adminLogin', root)).drivers, ['test01']);
  assert.ok((await operator.emitWithAck('updateLocation', fix)).error);
  assert.ok((await manage('add', '!')).error);
  const added = await manage('add', 'newdriver');
  assert.ok(added.password);
  assert.ok((await manage('add', 'newdriver')).error);
  assert.deepEqual(await manage('list'), { drivers: ['newdriver', 'test01'] });
  const user = { id: added.id, password: added.password };
  assert.ok((await driver.emitWithAck('driverLogin', user)).ok);
  assert.ok((await driver.emitWithAck('updateLocation', fix)).ok);
  const expired = once(driver, 'driverExpired'),
    end = once(driver, stopped);
  assert.deepEqual(await manage('remove', user.id), { drivers: ['test01'] });
  await Promise.all([expired, end]);
  assert.ok((await driver.emitWithAck('updateLocation', fix)).error);
  assert.ok((await driver.emitWithAck('driverLogin', user)).error);
  operator.emit('adminLogout');
  assert.ok((await manage('list')).error);
});

test('live updates, late join, single driver and explicit end', { timeout: 12000 }, async (t) => {
  const { connect, file, close, login } = await setup(t);
  const driver = connect();
  const passenger = connect();
  await once(passenger, 'connect');
  await login(driver);
  const received = once(passenger, event);
  assert.ok((await driver.emitWithAck('updateLocation', fix)).ok);
  const [point] = await received;
  assert.equal(point.latitude, fix.latitude);
  assert.deepEqual((await once(connect(), event))[0], point);
  await login(passenger);
  assert.ok((await passenger.emitWithAck('updateLocation', fix)).error);
  const end = once(passenger, stopped);
  driver.emit('stopTracking');
  await end;
  assert.ok((await passenger.emitWithAck('updateLocation', fix)).ok);
  const disconnect = once(driver, stopped);
  passenger.disconnect();
  await disconnect;
  await close();
  await assert.rejects(fs.access(file), { code: 'ENOENT' });
});

test('malformed packets rejected and an inactive feed expires', { timeout: 12000 }, async (t) => {
  const { connect, login } = await setup(t, 150);
  const client = connect();
  await login(client);
  for (const data of [
    null,
    {},
    { ...fix, longitude: 500 },
    { ...fix, latitude: '6.9' },
    { ...fix, busId: 'BUS-99' },
  ]) {
    assert.ok((await client.emitWithAck('updateLocation', data)).error);
  }
  const end = once(client, stopped);
  assert.ok((await client.emitWithAck('updateLocation', fix)).ok);
  await end;
});

test(
  'unauthorized GPS cannot enter history, including after a failed login',
  { timeout: 12000 },
  async (t) => {
    const { connect, file, close } = await setup(t);
    const client = connect();
    assert.ok((await client.emitWithAck('updateLocation', { ...fix, driver: true })).error);
    assert.ok((await client.emitWithAck('driverLogin', { id: 'test01', password: 'wrong' })).error);
    assert.ok((await client.emitWithAck('updateLocation', fix)).error);
    await close();
    await assert.rejects(fs.access(file), { code: 'ENOENT' });
  },
);

test(
  'logout, fresh connections and revocation all prevent sharing',
  { timeout: 12000 },
  async (t) => {
    const { connect, login, admin, credentials } = await setup(t);
    const client = connect();
    await login(client);
    assert.ok((await client.emitWithAck('updateLocation', fix)).ok);
    assert.ok((await connect().emitWithAck('updateLocation', fix)).error);
    const end = once(client, stopped);
    client.emit('driverLogout');
    await end;
    assert.ok((await client.emitWithAck('updateLocation', fix)).error);
    await login(client);
    admin.revoke(credentials.id);
    assert.ok((await client.emitWithAck('updateLocation', fix)).error);
    assert.ok((await client.emitWithAck('driverLogin', credentials)).error);
  },
);
