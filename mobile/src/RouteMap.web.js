import React, { useEffect, useRef, useState } from 'react';

import { Button, floating, Icon, ink } from './ui';

// Web Mercator pixels in the local Colombo map. Keep labels and markers
// screen-sized while the geographic layers pan and zoom underneath them.
function project({ longitude, latitude }) {
  return [
    (((longitude + 180) / 360) * 4096 - 2955) * 1024,
    ((1 - Math.asinh(Math.tan((latitude * Math.PI) / 180)) / Math.PI) * 2048 - 1967) * 1024,
  ];
}
const places = [
  ['Colombo', 79.858, 6.936, 22],
  ['Fort', 79.846, 6.944],
  ['Pettah', 79.856, 6.948],
  ['Mattakkuliya', 79.873, 6.975],
  ['Wattala', 79.889, 6.99, 16],
  ['Peliyagoda', 79.883, 6.963],
  ['Kelaniya', 79.924, 6.955, 16],
  ['Biyagama', 79.987, 6.962],
  ['Kiribathgoda', 79.927, 6.98],
  ['Wellampitiya', 79.897, 6.94],
  ['Kolonnawa', 79.894, 6.931],
  ['Mulleriyawa', 79.931, 6.928],
  ['Angoda', 79.919, 6.937],
  ['Athurugiriya', 79.99, 6.875, 15],
  ['Kotikawatta', 79.905, 6.925],
  ['Nawala', 79.886, 6.889],
  ['Nugegoda', 79.89, 6.865, 17],
  ['Maharagama', 79.928, 6.847, 16],
  ['Sri Jayawardenepura Kotte', 79.913, 6.879, 16],
  ['Thalawathugoda', 79.938, 6.873],
  ['Wellawatte', 79.861, 6.873],
  ['Bambalapitiya', 79.856, 6.89],
  ['Dehiwala', 79.867, 6.85, 15],
  ['Pannipitiya', 79.952, 6.847],
  ['Hokandara', 79.967, 6.877],
  ['Kottawa', 79.967, 6.841],
  ['Homagama', 80.003, 6.845],
  ['Kotikawatta East', 79.92, 6.924],
  ['Hanwella', 80.083, 6.91],
  ['Kaduwela East', 80.019, 6.927],
  ['Kahathuduwa', 79.981, 6.786],
  ['Mount Lavinia', 79.867, 6.834],
  ['Kesbewa', 79.938, 6.801],
  ['Piliyandala', 79.921, 6.802],
  ['Kadawatha', 79.952, 7.001],
  ['Moratuwa', 79.884, 6.79],
  ['Kelani River', 79.945, 6.947, 13],
  ['Indian Ocean', 79.824, 6.89, 15],
].map(([name, longitude, latitude, size = 13]) => ({
  name,
  size,
  xy: project({ longitude, latitude }),
}));
const halo = '0 0 3px white, 0 1px 3px white, 1px 0 3px white, -1px -1px 3px white';
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
const marker = {
  position: 'absolute',
  borderRadius: '50%',
  transform: 'translate(-50%,-50%)',
  padding: 0,
  cursor: 'pointer',
};

export default function RouteMap({
  route: { path, stops, busId, number },
  point,
  trip,
  focus,
  changeFocus,
  compact,

  tint: blue,
}) {
  const { line, stations, middle, span } = React.useMemo(() => {
    const line = path.map(project),
      stations = stops.map(project);
    const min = [0, 1].map((i) => Math.min(...line.map((p) => p[i])));
    const max = [0, 1].map((i) => Math.max(...line.map((p) => p[i])));
    return {
      line,
      stations,
      middle: min.map((v, i) => (v + max[i]) / 2),
      span: min.map((v, i) => Math.max(1, max[i] - v)),
    };
  }, [path, stops]);
  const ref = useRef(null);
  const drag = useRef(null);
  const [[w, h], setSize] = useState([0, 0]);
  const [manual, setManual] = useState(null);
  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: r }]) => setSize([r.width, r.height]));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const bus = point && project(point);
  const outside = bus && (bus[0] < 0 || bus[0] > 5120 || bus[1] < 0 || bus[1] > 4096);
  const padding = compact ? 154 : 195;
  const cx = w / 2;
  const cy = h / 2 + 12;
  const fit = Math.max(
    0.025,
    Math.min(1.5, (w - (compact ? 90 : 152)) / span[0], Math.max(0.035, (h - padding) / span[1])),
  );
  const selected = typeof focus === 'number' && !!stations[focus];
  const following = focus === 'bus' && bus && !outside;
  const camera =
    focus === 'manual' && manual
      ? manual
      : selected || following
        ? { center: selected ? stations[focus] : bus, scale: Math.max(fit * 2, 1.15) }
        : { center: middle, scale: fit };
  const { scale, center } = camera;
  const left =
    focus === 'route'
      ? cx - center[0] * scale
      : clamp(cx - center[0] * scale, Math.min(w - 5120 * scale, 0), Math.max(0, w - 5120 * scale));
  const top =
    focus === 'route'
      ? cy - center[1] * scale
      : clamp(cy - center[1] * scale, Math.min(h - 4096 * scale, 0), Math.max(0, h - 4096 * scale));
  const xy = ([x, y]) => [left + x * scale, top + y * scale];
  const at = (p) => ({ left: xy(p)[0], top: xy(p)[1] });
  function move(x, y, zoom) {
    setManual({ center: [x, y], scale: zoom });
    changeFocus('manual');
  }
  function zoom(factor, x = cx, y = cy) {
    const next = clamp(scale * factor, fit, Math.max(3, fit * 3));
    if (next === fit) return changeFocus('route');
    move((x - left) / scale + (cx - x) / next, (y - top) / scale + (cy - y) / next, next);
  }
  const occupied = stations.map(xy);
  if (bus) occupied.push(xy(bus));
  const labels = places.filter(({ xy: p, size, name }) => {
    const [x, y] = xy(p);
    const margin = name.length * size * (compact ? 0.23 : 0.29);
    if (
      x < margin ||
      x > w - margin ||
      y < 24 ||
      y > h - 28 ||
      (compact && scale < 0.4 && size < 15)
    )
      return false;
    if (
      (y < 80 && (x < 265 || x > w - 110)) ||
      (y > h - 105 && (x > w - 108 || Math.abs(x - w / 2) < 125))
    )
      return false;
    if (
      occupied.some(
        ([a, b]) => Math.abs(a - x) < (compact ? 76 : 105) && Math.abs(b - y) < (compact ? 31 : 43),
      )
    )
      return false;
    occupied.push([x, y]);
    return true;
  });
  const routeLine = line
    .map(xy)
    .map((p) => p.join(','))
    .join(' ');
  const done =
    trip.km === null
      ? ''
      : line
          .filter((_, i) => path[i].km <= trip.km)
          .map(xy)
          .map((p) => p.join(','))
          .join(' ');
  const small = scale < 0.33;
  return (
    <div
      ref={ref}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'clip',
        isolation: 'isolate',
        background: '#eef1ec',
        userSelect: 'none',
        fontFamily: 'm700, sans-serif',
      }}
    >
      <div
        style={{ position: 'absolute', inset: 0, touchAction: 'none', cursor: 'grab' }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, left, top, scale };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
          move(
            (cx - d.left - e.clientX + d.x) / d.scale,
            (cy - d.top - e.clientY + d.y) / d.scale,
            d.scale,
          );
        }}
        onWheel={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          zoom(e.deltaY > 0 ? 0.85 : 1.18, e.clientX - r.left, e.clientY - r.top);
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(to right,#aedcf5 ' +
              Math.round(left + 1550 * scale) +
              'px,#f2f2ed ' +
              Math.round(left + 1710 * scale) +
              'px)',
          }}
        />
        <img
          alt=""
          draggable="false"
          src="/colombo.webp"
          style={{
            position: 'absolute',
            pointerEvents: 'none',
            maskImage: 'linear-gradient(to right, transparent, black 9%,black 86%,transparent)',
            left,
            top,
            width: 5120 * scale,
            height: 4096 * scale,
          }}
        />
        {labels.map(({ name, size, xy: p }) => {
          const water = /Ocean|River/.test(name);
          return (
            <span
              key={name}
              style={{
                position: 'absolute',
                ...at(p),
                transform: 'translate(-50%,-50%)',
                fontSize: compact ? size * 0.78 : size,
                color: water ? '#4785b0' : size > 15 ? '#69737d' : '#828a91',
                letterSpacing: water ? 1.2 : 0,
                whiteSpace: 'nowrap',
                textShadow: water ? 'none' : halo,
              }}
            >
              {name}
            </span>
          );
        })}
        <svg width="100%" height="100%" style={{ position: 'absolute', pointerEvents: 'none' }}>
          <g fill="none" strokeLinejoin="round" strokeLinecap="round">
            <polyline points={routeLine} stroke="white" strokeWidth={compact ? 7 : 10} />
            <polyline points={routeLine} stroke={blue} strokeWidth={compact ? 4 : 6} />
            {done && (
              <polyline
                points={done}
                stroke="#9eb7ea"
                strokeDasharray="4 6"
                strokeWidth={compact ? 4 : 6}
              />
            )}
          </g>
        </svg>
      </div>
      {stations.map((p, i) => {
        const active = focus === i,
          end = i === stations.length - 1 || i === 0;
        const radius = (end ? 11 : 8) * (scale < 0.16 ? 0.61 : compact ? 0.78 : 1);
        const [sx, sy] = xy(p);
        const nearBus =
          bus &&
          Math.abs(xy(bus)[0] - sx) < (compact ? 48 : 65) &&
          Math.abs(xy(bus)[1] - sy) < (compact ? 32 : 46);
        const show = active || (!nearBus && (!small || end || i === trip.next));
        const above =
          number === '177'
            ? ['Kaduwela', 'Borella'].includes(stops[i].name)
            : number === '100'
              ? i !== trip.next
              : end || i % 2 === 1;
        const side = number === '100';
        return (
          <button
            key={i}
            aria-label={stops[i].name}
            onClick={() => changeFocus(i)}
            style={{
              ...marker,
              ...at(p),
              background: end ? blue : 'white',
              border: end ? '3px solid white' : '3px solid ' + blue,
              width: radius * 2,
              height: radius * 2,
              boxShadow: active ? '0 0 0 10px #21325c33' : '0 1px 6px #10386844',
              zIndex: active ? 2 : 1,
            }}
          >
            {show && (
              <span
                style={{
                  position: 'absolute',
                  fontFamily: 'm800',
                  whiteSpace: 'nowrap',
                  color: active ? blue : ink,
                  fontSize: compact ? 11 : 14,
                  textShadow: halo,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  maxWidth: compact ? 95 : 180,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  ...(side
                    ? {
                        top: '50%',
                        left: above ? '160%' : 'auto',
                        right: above ? 'auto' : '160%',
                        transform: 'translateY(-50%)',
                      }
                    : above
                      ? { bottom: radius * 2 + 1 }
                      : { top: radius * 2 + 2 }),
                }}
              >
                {stops[i].name}
              </span>
            )}
          </button>
        );
      })}
      {bus && !outside && (
        <button
          aria-label={'Follow ' + busId}
          onClick={() => changeFocus('bus')}
          style={{
            ...marker,
            ...at(bus),
            zIndex: 3,
            width: compact ? 36 : 48,
            height: compact ? 36 : 48,
            border: '3px solid white',
            background: ink,
            borderRadius: '36%',
            boxShadow: '0 0 0 10px #21325c23,0 3px 10px #163b8d66',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <Icon name="bus" size={compact ? 21 : 27} color="#ffca40" />
          <span
            style={{
              position: 'absolute',
              display: xy(bus)[1] < (compact ? 83 : 100) ? 'none' : 'block',
              bottom: 'calc(100% + 9px)',
              background: ink,
              color: 'white',
              whiteSpace: 'nowrap',
              fontFamily: 'm800',
              fontSize: compact ? 10 : 12,
              padding: '5px 10px',
              borderRadius: 12,
            }}
          >
            {busId}
          </span>
        </button>
      )}
      {outside && (
        <span
          style={{
            position: 'absolute',
            top: '24%',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'white',
            padding: 10,
            borderRadius: 10,
          }}
        >
          Bus outside map area
        </span>
      )}
      <div
        style={{
          ...floating,
          position: 'absolute',
          bottom: compact ? 28 : 36,
          right: compact ? 12 : 22,
          overflow: 'hidden',
        }}
      >
        {[1.4, 1 / 1.4].map((factor, i) => (
          <Button
            key={i}
            label={i ? 'Zoom out' : 'Zoom in'}
            onPress={() => zoom(factor)}
            style={{
              width: compact ? 38 : 46,
              height: compact ? 38 : 46,
              borderTopWidth: i,
              borderColor: '#e2e6ef',
            }}
          >
            <Icon name={i ? 'minus' : 'plus'} size={22} />
          </Button>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          right: 0,
          bottom: 0,
          padding: '3px 6px',
          background: '#ffffffc9',
          font: '11px Arial',
          color: '#556274',
        }}
      >
        <a
          style={{ color: 'inherit' }}
          href="https://openfreemap.org"
          target="_blank"
          rel="noreferrer"
        >
          OpenFreeMap
        </a>{' '}
        ·{' '}
        <a
          style={{ color: 'inherit' }}
          href="https://openmaptiles.org"
          target="_blank"
          rel="noreferrer"
        >
          © OpenMapTiles
        </a>{' '}
        ·{' '}
        <a
          style={{ color: 'inherit' }}
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap
        </a>
      </div>
    </div>
  );
}
