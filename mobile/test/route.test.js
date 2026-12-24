const test = require('node:test');
const assert = require('node:assert/strict');
const { tripFor, stops, positionAt, length } = require('../src/route');

test('all routes advance in both directions with independent distance and ETA', () => {
  const routes = require('../src/route').routes;
  for (const [number, origin, destination] of [
    ['177', 'Kaduwela', 'Kollupitiya'],
    ['138', 'Homagama', 'Pettah'],
    ['100', 'Moratuwa', 'Pettah'],
    ['120', 'Piliyandala', 'Pettah'],
    ['154', 'Angulana', 'Kiribathgoda'],
    ['170', 'Athurugiriya', 'Pettah'],
    ['190', 'Meegoda', 'Pettah'],
    ['135', 'Kohuwala', 'Kelaniya'],
    ['155', 'Mattakkuliya', 'Soysapura'],
    ['163', 'Dehiwala', 'Battaramulla'],
    ['176', 'Kotahena', 'Dehiwala'],
    ['178', 'Narahenpita', 'Mattakkuliya'],
  ]) {
    const pair = routes.filter((r) => r.number === number);
    assert.equal(pair.length, 2);
    const [out, back] = pair;
    assert.notEqual(out.busId, back.busId);
    assert.equal(out.stops[0].name, origin);
    assert.equal(out.stops.at(-1).name, destination);
    assert.deepEqual(
      back.stops.map((s) => s.name),
      out.stops.map((s) => s.name).reverse(),
    );
  }
  for (const r of routes) {
    const last = r.stops.at(-1);
    assert.equal(r.tripFor(last).arrived, true);
    const moving = r.tripFor({ ...r.positionAt(r.length - 1), speed: 10 });
    assert.equal(moving.eta(last), 2);
    for (const [i, stop] of r.stops.entries()) {
      assert.equal(r.tripFor(stop).next, Math.min(i + 1, r.stops.length - 1), stop.name);
    }
  }
});

test('a new passenger sees the correct segment, distance and ETA', () => {
  const trip = tripFor({ ...positionAt(stops[3].km - 1.5), speed: 25 / 3 });
  assert.equal(trip.next, 3);
  assert.ok(Math.abs(trip.distance - 1.5) < 0.001);
  assert.equal(trip.eta(stops[3]), 3);
  assert.equal(trip.eta(stops[1]), null);
});

test('advances through the main stops and recognizes the destination', () => {
  for (const [i, stop] of stops.entries()) {
    const trip = tripFor(stop);
    assert.equal(trip.next, Math.min(i + 1, stops.length - 1));
    assert.equal(trip.arrived, i === stops.length - 1);
  }
  assert.equal(tripFor(positionAt(length)).distance, 0);
});

test('no phantom ETA when stationary, offline or outside the corridor', () => {
  assert.equal(tripFor({ ...stops[1], speed: 0 }).eta(stops[3]), null);
  assert.equal(tripFor(null).next, -1);
  assert.equal(tripFor({ latitude: 6, longitude: 79, speed: 9 }).distance, null);
});
