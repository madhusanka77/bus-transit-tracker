// Approximate road geometry for the six main stops, east to west.
const legs = require('./geometry.json');
const names = ['Kaduwela', 'Malabe', 'Battaramulla', 'Rajagiriya', 'Borella', 'Kollupitiya'];
const kmLat = 111.195;
const kmLon = kmLat * Math.cos((6.91 * Math.PI) / 180);
const offset = (a, b) => [(b.longitude - a.longitude) * kmLon, (b.latitude - a.latitude) * kmLat];

function buildRoute(number, busId, names, legs) {
  const path = [];
  const stops = [];
  let length = 0;
  for (const [index, leg] of legs.entries()) {
    for (const [longitude, latitude] of leg) {
      const point = { longitude, latitude };
      const previous = path[path.length - 1];
      const distance = previous ? Math.hypot(...offset(previous, point)) : 0;
      if (previous && distance < 0.001) continue;
      length += distance;
      path.push({ ...point, km: length });
    }
    if (!index) stops.push({ ...path[0], name: names[0] });
    stops.push({ ...path[path.length - 1], name: names[index + 1] });
  }

  function positionAt(km) {
    const index = path.findIndex((p) => p.km >= km);
    if (index < 0) return path[path.length - 1];
    if (!index) return path[0];
    const a = path[index - 1],
      b = path[index];
    const t = (km - a.km) / (b.km - a.km);
    return {
      latitude: a.latitude + t * (b.latitude - a.latitude),
      longitude: a.longitude + t * (b.longitude - a.longitude),
      km,
    };
  }

  // Project onto the nearest segment so joining mid-trip and skipping stops both work.
  function locate(point) {
    let nearest = Infinity,
      km = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const [x, y] = offset(a, point);
      const [dx, dy] = offset(a, b);
      const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)));
      const distance = Math.hypot(x - dx * t, y - dy * t);
      if (distance < nearest) {
        nearest = distance;
        km = a.km + t * (b.km - a.km);
      }
    }
    return nearest > 0.75 ? null : km;
  }

  function tripFor(point) {
    const km = point ? locate(point) : null;
    const speed = point ? Math.max(0, point.speed || 0) * 3.6 : null;
    const arrived = km !== null && length - km < 0.08;
    const next =
      km === null
        ? -1
        : arrived
          ? stops.length - 1
          : stops.findIndex((stop) => stop.km > km + 0.05);
    const distance = next < 0 ? null : arrived ? 0 : stops[next].km - km;
    const eta = (stop) => {
      if (km === null || stop.km < km - 0.05 || speed < 2) return null;
      return Math.max(1, Math.round((60 * (stop.km - km)) / speed));
    };
    return { km, speed, next, distance, arrived, eta };
  }

  return { number, busId, stops, path, length, positionAt, tripFor };
}
const athurugiriyaToPettah = [
  'Athurugiriya',
  'Malabe',
  'Battaramulla',
  'Rajagiriya',
  'Borella',
  'Town Hall',
  'Lake House',
  'Pettah',
];
const outbound = [
  buildRoute('177', 'BUS-01', names, legs),
  buildRoute(
    '138',
    'BUS-02',
    [
      'Homagama',
      'Kottawa',
      'Pannipitiya',
      'Maharagama',
      'Nugegoda',
      'Kirulapone',
      'Thummulla',
      'Town Hall',
      'Slave Island',
      'Fort',
      'Pettah',
    ],
    require('./138.json'),
  ),
  buildRoute(
    '100',
    'BUS-03',
    [
      'Moratuwa',
      'Ratmalana',
      'Dehiwala',
      'Wellawatte',
      'Bambalapitiya',
      'Kollupitiya',
      'Galle Face',
      'Fort',
      'Pettah',
    ],
    require('./100.json'),
  ),
  buildRoute(
    '120',
    'BUS-07',
    [
      'Piliyandala',
      'Boralesgamuwa',
      'Pepiliyana',
      'Kohuwala',
      'Pamankada',
      'Thummulla',
      'Town Hall',
      'Pettah',
    ],
    require('./120.json'),
  ),
  buildRoute(
    '154',
    'BUS-09',
    [
      'Angulana',
      'Ratmalana',
      'Dehiwala',
      'Wellawatte',
      'Bambalapitiya',
      'Thummulla',
      'BMICH',
      'Borella',
      'Dematagoda',
      'Orugodawatta',
      'Kelaniya',
      'Kiribathgoda',
    ],
    require('./154.json'),
  ),
  buildRoute('170', 'BUS-11', athurugiriyaToPettah, require('./170.json')),
  buildRoute(
    '190',
    'BUS-13',
    ['Meegoda', 'Godagama', ...athurugiriyaToPettah],
    require('./190.json'),
  ),
  buildRoute(
    '135',
    'BUS-15',
    [
      'Kohuwala',
      'Pamankada',
      'Narahenpita',
      'Borella',
      'Dematagoda',
      'Orugodawatta',
      'Peliyagoda',
      'Kelaniya',
    ],
    require('./135.json'),
  ),
  buildRoute(
    '155',
    'BUS-17',
    [
      'Mattakkuliya',
      'Modera',
      'Kotahena',
      'Maradana',
      'Town Hall',
      'Thummulla',
      'Bambalapitiya',
      'Wellawatte',
      'Dehiwala',
      'Ratmalana',
      'Soysapura',
    ],
    require('./155.json'),
  ),
  buildRoute(
    '163',
    'BUS-19',
    ['Dehiwala', 'Kalubowila', 'Kohuwala', 'Nugegoda', 'Pita Kotte', 'Ethul Kotte', 'Battaramulla'],
    require('./163.json'),
  ),
  buildRoute(
    '176',
    'BUS-21',
    ['Kotahena', 'Maradana', 'Borella', 'Rajagiriya', 'Nawala', 'Nugegoda', 'Kohuwala', 'Dehiwala'],
    require('./176.json'),
  ),
  buildRoute(
    '178',
    'BUS-23',
    ['Narahenpita', 'Borella', 'Dematagoda', 'Orugodawatta', 'Ingurukade', 'Mattakkuliya'],
    require('./178.json'),
  ),
];
// Return services share stop names, but follow their own road geometry and live feed.
const returns = {
  177: ['BUS-06', require('./177-return.json')],
  138: ['BUS-04', require('./138-return.json')],
  100: ['BUS-05', require('./100-return.json')],
  120: ['BUS-08', require('./120-return.json')],
  154: ['BUS-10', require('./154-return.json')],
  170: ['BUS-12', require('./170-return.json')],
  190: ['BUS-14', require('./190-return.json')],
  135: ['BUS-16', require('./135-return.json')],
  155: ['BUS-18', require('./155-return.json')],
  163: ['BUS-20', require('./163-return.json')],
  176: ['BUS-22', require('./176-return.json')],
  178: ['BUS-24', require('./178-return.json')],
};
const routes = outbound.flatMap((route) => {
  const reverse = returns[route.number];
  if (!reverse) return [route];
  const names = route.stops.map((stop) => stop.name).reverse();
  return [route, buildRoute(route.number, reverse[0], names, reverse[1])];
});
// Reuse known road segments. For new stop pairs draw a direct connection
// without sending custom coordinates to an external routing service.
function fromCatalog({ number, busId, stops }) {
  const original = routes.find(
    (r) =>
      r.number === number &&
      r.stops.length === stops.length &&
      r.stops.every(
        (p, i) =>
          p.name === stops[i].name &&
          p.latitude === stops[i].latitude &&
          p.longitude === stops[i].longitude,
      ),
  );
  if (original) return original.busId === busId ? original : { ...original, busId };
  let approximate = false;
  const coords = (p) => [p.longitude, p.latitude];
  const near = (a, b) => a.name === b.name && Math.hypot(...offset(a, b)) < 0.1;
  const segments = stops.slice(1).map((b, i) => {
    const a = stops[i];
    for (const r of routes) {
      const start = r.stops.find((p) => near(a, p)),
        end = r.stops.find((p) => near(b, p));
      if (start && end && start.km < end.km) {
        return r.path.filter((p) => p.km >= start.km && p.km <= end.km).map(coords);
      }
    }
    approximate = true;
    return [coords(a), coords(b)];
  });
  return {
    ...buildRoute(
      number,
      busId,
      stops.map((p) => p.name),
      segments,
    ),
    approximate,
  };
}
module.exports = { ...routes[0], routes, fromCatalog };
