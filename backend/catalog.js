const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const { routes } = require('../mobile/src/route');

const { sameDirection, updateRoutes } = require('./routeRules');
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
      return updateRoutes(state, data, save);
    },
  };
}
module.exports = { openCatalog };
