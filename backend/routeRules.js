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

function sameDirection(r, number, points) {
  return (
    r.number === number &&
    r.stops[0].name.toLowerCase() === points[0].name.toLowerCase() &&
    r.stops.at(-1).name.toLowerCase() === points.at(-1).name.toLowerCase()
  );
}

function updateRoutes(state, data, save) {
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
}

module.exports = { sameDirection, updateRoutes };
