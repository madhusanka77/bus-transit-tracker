import React, { useState } from 'react';
import { View, TextInput, StyleSheet, Switch } from 'react-native';
import { routes } from './route';
import { Button, Icon, Label, blue, muted, ink, row, line, floating } from './ui';

const red = '#b82d3d';
const direction = (r) => r.stops[0].name + ' → ' + r.stops.at(-1).name;

function Input({ label, value, change, placeholder, maxLength = 48 }) {
  return (
    <View style={{ gap: 6, flexGrow: 1 }}>
      <Label size={13} weight={800}>
        {label}
      </Label>
      <TextInput
        style={s.input}
        accessibilityLabel={label}
        value={value}
        onChangeText={change}
        placeholder={placeholder}
        placeholderTextColor={muted}
        autoCorrect={false}
        maxLength={maxLength}
      />
    </View>
  );
}

export default function RouteAdmin({ catalog, socket }) {
  const [mode, setMode] = useState('list');
  const [number, setNumber] = useState('');
  const [stops, setStops] = useState([]);
  const [both, setBoth] = useState(true);
  const [query, setQuery] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [custom, setCustom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const known = new Map();
  for (const r of [...routes, ...catalog]) for (const p of r.stops) known.set(p.name.toLowerCase(), p);
  const options = [...known.values()]
    .filter(
      (p) =>
        p.name.toLowerCase().includes(query.trim().toLowerCase()) &&
        !stops.some((a) => a.name === p.name),
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  function reset(next) {
    setMode(next);
    setNumber('');
    setBoth(true);
    setStops([]);
    setQuery('');
    setLat('');
    setLng('');
    setCustom(false);
    setError('');
    setMessage('');
  }
  function append({ name, latitude, longitude }) {
    setStops([...stops, { name, latitude, longitude }]);
    setQuery('');
    setCustom(false);
    setLat('');
    setLng('');
    setError('');
  }
  function send(data) {
    if (busy || !socket.connected) return;
    setError('');
    setBusy(true);
    socket.timeout(10000).emit('manageRoutes', data, (err, result) => {
      setBusy(false);
      if (err || result?.error || !result?.ok)
        return setError(result?.error || 'Check your connection and refresh the list.');
      reset('list');
      setMessage(
        data.action === 'remove'
          ? 'Direction removed.'
          : both
            ? 'Both directions added.'
            : 'Route added.',
      );
    });
  }
  function primary(label, fn, disabled = false, color = blue) {
    return (
      <Button
        label={label}
        disabled={disabled || busy}
        onPress={fn}
        style={[s.action, { backgroundColor: color }]}
      >
        <Label color="white" weight={800}>
          {busy ? 'Saving…' : label}
        </Label>
      </Button>
    );
  }
  return (
    <View style={[floating, { padding: 18, gap: 15 }]}>
      <View style={[row, { justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }]}>
        <Label weight={800} size={19}>
          {mode === 'list'
            ? 'Routes (' + catalog.length + ')'
            : mode === 'add'
              ? 'New route'
              : 'Remove direction?'}
        </Label>
        {mode === 'list' ? (
          <Button label="Add route" style={s.action} onPress={() => reset('add')}>
            <Icon name="plus" color="white" size={18} />
            <Label weight={800} color="white">
              Add route
            </Label>
          </Button>
        ) : (
          <Button label="Cancel" disabled={busy} onPress={() => reset('list')}>
            <Label color={blue}>Cancel</Label>
          </Button>
        )}
      </View>
      {!!message && (
        <Label color="#08765b" accessibilityLiveRegion="polite">
          {message}
        </Label>
      )}
      {mode === 'list' ? (
        <>
          {!catalog.length && <Label color={muted}>Add a route to start tracking buses.</Label>}
          {catalog.map((r) => (
            <View key={r.busId} style={s.item}>
              <View style={s.badge}>
                <Label weight={800} color={blue}>
                  {r.number}
                </Label>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Label weight={800}>{direction(r)}</Label>
                <Label color={muted} size={12}>
                  {r.busId} · {r.stops.length} stops
                </Label>
              </View>
              <Button
                label={'Remove ' + r.number + ' ' + direction(r)}
                onPress={() => reset(r)}
                style={{ minHeight: 40 }}
              >
                <Icon name="trash-can-outline" color={red} />
                <Label size={12} color={red}>
                  Remove
                </Label>
              </Button>
            </View>
          ))}
        </>
      ) : mode === 'add' ? (
        <>
          <Input
            label="Route number"
            maxLength={8}
            value={number}
            change={(v) => setNumber(v.toUpperCase())}
            placeholder="e.g. 120"
          />
          <View style={[row, { gap: 12 }]}>
            <View style={{ flex: 1, gap: 3 }}>
              <Label weight={800}>Include return trip</Label>
              <Label size={12} color={muted}>
                Each direction gets a separate bus ID.
              </Label>
            </View>
            <Switch
              accessibilityLabel="Include return trip"
              value={both}
              onValueChange={setBoth}
              trackColor={{ true: blue }}
            />
          </View>
          <Label weight={800}>Stops in travel order ({stops.length})</Label>
          {!stops.length && (
            <Label size={13} color={muted}>
              Choose a starting point, then add stops up to the destination.
            </Label>
          )}
          {stops.map((p, i) => (
            <View key={i} style={[row, { gap: 10 }]}>
              <Label color={blue} weight={800}>
                {i + 1}
              </Label>
              <Label style={{ flex: 1 }}>{p.name}</Label>
              <Button
                label={'Delete stop ' + p.name}
                hitSlop={6}
                onPress={() => setStops(stops.filter((_, j) => i !== j))}
              >
                <Icon name="close" color={muted} />
              </Button>
            </View>
          ))}
          {stops.length < 40 && (
            <>
              <Input
                label={custom ? 'Stop name' : 'Find a stop'}
                value={query}
                change={setQuery}
                placeholder={custom ? 'Name of the new stop' : 'Search by name'}
              />
              {custom ? (
                <>
                  <View style={[row, { gap: 10, flexWrap: 'wrap' }]}>
                    <Input label="Latitude" value={lat} change={setLat} placeholder="6.91465" />
                    <Input label="Longitude" value={lng} change={setLng} placeholder="79.87764" />
                  </View>
                  <Label size={12} color={muted}>
                    Colombo map bounds · 6.752–7.100 N, 79.717–80.156 E
                  </Label>
                  <Button
                    label="Add stop"
                    style={s.badge}
                    onPress={() => {
                      if (
                        !query.trim() ||
                        !(+lat >= 6.752 && +lat <= 7.1 && +lng >= 79.717 && +lng <= 80.156)
                      )
                        return setError('Enter a stop name and coordinates within the map.');
                      append({ name: query.trim(), latitude: +lat, longitude: +lng });
                    }}
                  >
                    <Label color={blue} weight={800}>
                      Add stop
                    </Label>
                  </Button>
                </>
              ) : (
                <View style={[row, { flexWrap: 'wrap', gap: 7 }]}>
                  {options.slice(0, 8).map((p) => (
                    <Button
                      key={p.name}
                      label={'Add ' + p.name}
                      style={s.badge}
                      onPress={() => append(p)}
                    >
                      <Label color={blue} size={13}>
                        + {p.name}
                      </Label>
                    </Button>
                  ))}
                  {!options.length && (
                    <Label size={13} color={muted}>
                      No more matching stops.
                    </Label>
                  )}
                </View>
              )}
              <Button
                label={custom ? 'Use existing stops' : 'New stop with GPS coordinates'}
                onPress={() => setCustom(!custom)}
              >
                <Icon name="map-marker-plus-outline" color={blue} size={17} />
                <Label color={blue} size={13}>
                  {custom ? 'Use existing stops' : 'New stop with GPS coordinates'}
                </Label>
              </Button>
            </>
          )}
          <Label color={muted} size={12}>
            Unknown road sections are drawn as straight lines. Add intermediate stops to improve the
            estimate.
          </Label>
          {primary(
            'Save route',
            () => send({ action: 'add', number: number.trim(), stops, both }),
            !number.trim() || stops.length < 2 || custom,
          )}
        </>
      ) : (
        <>
          <Label weight={800}>
            {mode.number} · {direction(mode)} · {mode.busId}
          </Label>
          <Label color={muted}>
            This removes only this direction for everyone and stops its live trip immediately.
          </Label>
          {primary('Confirm removal', () => send({ action: 'remove', busId: mode.busId }), false, red)}
        </>
      )}
      {!!error && (
        <Label accessibilityLiveRegion="polite" color={red}>
          {error}
        </Label>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  input: {
    fontFamily: 'm600',
    height: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: line,
    backgroundColor: '#f6f9f9',
    color: ink,
    borderRadius: 10,
  },
  action: { height: 42, paddingHorizontal: 14, backgroundColor: blue, borderRadius: 11 },
  badge: { backgroundColor: '#e7eeff', borderRadius: 9, padding: 9 },
  item: { ...row, gap: 9, borderTopWidth: 1, borderColor: line, paddingTop: 12 },
});
