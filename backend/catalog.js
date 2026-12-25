const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const { routes } = require('../mobile/src/route');

function validate(number, stops) {
  if (typeof number !== 'string' || !/^[A-Z0-9][A-Z0-9/-]{0,7}$/.test(number))
    return 'Enter a route number of 1–8 letters or digits, optionally with / or -.';
  if (!Array.isArray(stops) || stops.length < 2 || stops.length > 40)
    return 'Choose 2 to 40 stops in travel order.';
  const names = new Set();
  for (const stop of stops) {
    const { name, latitude, longitude } = stop || {};
    if (typeof name !== 'string' || !name.trim() || name.length > 48 || name.trim() !== name)
      return 'Each stop needs a name of 1–48 characters.';
    if (names.has(name.toLowerCase())) return 'Choose each stop only once.';
    names.add(name.toLowerCase());
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < 6.752 ||
      latitude > 7.1 ||
      longitude < 79.717 ||
      longitude > 80.156
    )
      return 'Use coordinates within the Colombo map area.';
  }
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i];
    if (
      stops
        .slice(0, i)
        .some((b) => Math.hypot(a.latitude - b.latitude, a.longitude - b.longitude) < 0.001)
    )
      return 'Choose stops at least 110 metres apart.';
  }
}

function openCatalog(file = path.join(process.env.BUSLINE_DATA_DIR || __dirname, 'drivers.sqlite')) {
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE IF NOT EXISTS route_catalog (id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
  const initial = routes.map(({ number, busId, stops }) => ({ number, busId, stops }));
  const nextId = initial.length + 1;
  const version = 3;
  db.prepare('INSERT OR IGNORE INTO route_catalog VALUES (1,?)').run(
    JSON.stringify({ items: initial, next: nextId, version }),
  );
  let state = JSON.parse(db.prepare('SELECT data FROM route_catalog WHERE id=1').get().data);
  function save(items, next = state.next) {
    const updated = { items, next, version };
    db.prepare('UPDATE route_catalog SET data=? WHERE id=1').run(JSON.stringify(updated));
    state = updated;
  }
  // Only seed directions introduced since the saved version, preserving admin removals.
  const previousSize = { 1: 6, 2: 14 }[state.version ?? 1];
  if (previousSize) {
    const items = [...state.items];
    let next = Math.max(state.next, nextId);
    for (const route of initial.slice(previousSize)) {
      if (items.some((r) => sameDirection(r, route.number, route.stops))) continue;
      const busId = Number(route.busId.slice(4)) < state.next ? 'BUS-' + next++ : route.busId;
      items.push({ ...route, busId });
    }
    save(items, next);
  }
  return {
    list: () => state.items,
    close: () => db.close(),
    update(data) {
      if (data?.action === 'remove') {
        const items = state.items.filter((r) => r.busId !== data.busId);
        if (items.length === state.items.length) return 'This direction no longer exists.';
        save(items);
        return;
      }
      if (data?.action !== 'add') return 'Unknown action.';
      const { number, stops } = data;
      const error = validate(number, stops);
      if (error) return error;
      const clean = stops.map(({ name, latitude, longitude }) => ({ name, latitude, longitude }));
      const directions = data.both === true ? [clean, [...clean].reverse()] : [clean];
      const items = [...state.items];
      let next = state.next;
      for (const points of directions) {
        if (items.some((r) => sameDirection(r, number, points)))
          return 'That route number and direction already exist.';
        items.push({ number, busId: 'BUS-' + String(next++).padStart(2, '0'), stops: points });
      }
      save(items, next);
    },
  };
}
function sameDirection(r, number, points) {
  return (
    r.number === number &&
    r.stops[0].name.toLowerCase() === points[0].name.toLowerCase() &&
    r.stops.at(-1).name.toLowerCase() === points.at(-1).name.toLowerCase()
  );
}
module.exports = { openCatalog };
