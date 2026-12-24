import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { blue, ink, muted, line, row, floating, Icon, Label, Button } from './src/ui';
import { useTracker } from './src/useTracker';
import * as Location from 'expo-location';
import RouteMap from './src/RouteMap';
import BusArt from './src/BusArt';
import AdminPanel from './src/AdminPanel';

function StopList({ stops, trip, focus, changeFocus, compact, tight }) {
  return (
    <View style={{ flexGrow: 1 }}>
      <View style={[row, { justifyContent: 'space-between', marginBottom: 10 }]}>
        <Label weight={800} size={18}>
          Route stops
        </Label>
        <Button
          label="Show full route"
          onPress={() => changeFocus('route')}
          style={{ height: 32, gap: 5 }}
        >
          <Icon name="map-outline" color={blue} size={17} />
          <Label weight={800} color={blue} size={13}>
            Full route
          </Label>
        </Button>
      </View>
      {stops.map((stop, i) => {
        const past = i < trip.next;
        const next = i === trip.next;
        const eta = trip.eta(stop);
        const selected = i === focus;
        return (
          <Button
            key={stop.name}
            label={'Locate ' + stop.name}
            onPress={() => changeFocus(i)}
            style={[
              styles.stop,
              { minHeight: tight ? 38 : compact ? 49 : 54 },
              (next || selected) && { backgroundColor: selected ? '#e2ebff' : '#eef3ff' },
            ]}
          >
            <View style={styles.track}>
              {i > 0 && (
                <View
                  style={[
                    styles.trackLine,
                    { top: 0 },
                    i <= trip.next && { backgroundColor: blue },
                  ]}
                />
              )}
              {i < stops.length - 1 && (
                <View
                  style={[styles.trackLine, { bottom: 0 }, past && { backgroundColor: blue }]}
                />
              )}
              {past ? (
                <View style={styles.check}>
                  <Icon name="check" color="white" size={12} />
                </View>
              ) : (
                <View style={[styles.stopDot, next && styles.nextDot]} />
              )}
            </View>
            <Label
              numberOfLines={1}
              style={{ flexShrink: 1 }}
              size={15}
              weight={next ? 800 : 700}
              color={next ? blue : past ? muted : ink}
            >
              {stop.name}
            </Label>
            {next && (
              <View style={styles.next}>
                <Label color="white" size={10} weight={800}>
                  {trip.arrived ? 'Arrived' : 'Next'}
                </Label>
              </View>
            )}
            <View style={{ flex: 1 }} />
            <Label size={13} color={next ? blue : muted} weight={next ? 800 : 600}>
              {past
                ? 'Passed'
                : next && trip.arrived
                  ? 'Here'
                  : eta
                    ? eta + ' min'
                    : stop.km.toFixed(1) + ' km'}
            </Label>
            <Icon name="chevron-right" size={17} color={selected ? blue : '#9aa8bc'} />
          </Button>
        );
      })}
    </View>
  );
}

function DriverLogin({ tracker: t, onAdmin }) {
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const disabled = !t.connected || t.loggingIn || !id.trim() || !password;
  function submit() {
    if (disabled) return;
    t.login(id, password);
    setPassword('');
    setVisible(false);
  }
  return (
    <View style={{ gap: 12 }}>
      <Label size={13} color={muted}>
        Only authorized drivers can share the location of {t.route.busId}.
      </Label>
      <Label size={13} weight={800}>
        Driver ID
      </Label>
      <View style={styles.field}>
        <Icon name="account-outline" color={muted} />
        <TextInput
          accessibilityLabel="Driver ID"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          placeholder="Enter driver ID"
          placeholderTextColor={muted}
          maxLength={32}
          style={styles.input}
          value={id}
          onChangeText={setId}
        />
      </View>
      <Label size={13} weight={800}>
        Password
      </Label>
      <View style={styles.field}>
        <Icon name="lock-outline" color={muted} />
        <TextInput
          accessibilityLabel="Password"
          secureTextEntry={!visible}
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Enter password"
          placeholderTextColor={muted}
          maxLength={128}
          value={password}
          style={styles.input}
          onChangeText={setPassword}
          onSubmitEditing={submit}
        />
        <Button
          label={visible ? 'Hide password' : 'Show password'}
          hitSlop={8}
          onPress={() => setVisible(!visible)}
        >
          <Icon name={visible ? 'eye-off-outline' : 'eye-outline'} color={muted} />
        </Button>
      </View>
      {(!t.connected || !!t.error) && (
        <Label accessibilityLiveRegion="polite" color="#b13232" size={13}>
          {t.error || 'Waiting for the tracking server.'}
        </Label>
      )}
      <Button label="Sign in" disabled={disabled} onPress={submit} style={styles.primary}>
        <Label color="white" weight={800}>
          {t.loggingIn ? 'Signing in…' : 'Sign in'}
        </Label>
        <Icon name="arrow-right" color="white" />
      </Button>
      <Button label="Admin panel" onPress={onAdmin} style={{ height: 38 }}>
        <Icon name="shield-key-outline" color={blue} size={18} />
        <Label color={blue} weight={800}>
          Admin panel
        </Label>
      </Button>
    </View>
  );
}

function DriverPanel({ tracker: t }) {
  const busy = !t.sharing && !!t.live;
  return (
    <View style={{ gap: 10 }}>
      <View style={[row, { gap: 8 }]}>
        <Icon name="shield-check-outline" color={blue} />
        <Label weight={800} size={16} numberOfLines={1} style={{ flex: 1 }}>
          {t.driverId}
        </Label>
        <Button
          label="Sign out"
          onPress={() => {
            t.switchRole(false);
            t.closeDriver?.();
          }}
        >
          <Label color={blue} weight={800}>
            Sign out
          </Label>
        </Button>
      </View>
      <Label color={t.error ? '#b13232' : muted} size={13}>
        {t.error ||
          (!t.connected
            ? 'Waiting for the tracking server.'
            : busy
              ? t.route.busId + ' already has a driver.'
              : 'Keep the app open. Anyone using Busline can see your live GPS position while you share. Stop sharing at the end of your trip.')}
      </Label>
      <Button
        label={t.sharing ? 'Stop sharing' : 'Start sharing'}
        disabled={!t.sharing && (!t.connected || busy)}
        onPress={t.toggleShare}
        style={[styles.primary, { backgroundColor: t.sharing ? '#c83742' : blue }]}
      >
        <Icon name={t.sharing ? 'stop-circle-outline' : 'broadcast'} color="white" />
        <Label color="white" weight={800}>
          {t.sharing ? 'Stop sharing' : 'Start sharing location'}
        </Label>
      </Button>
    </View>
  );
}

const coral = '#c33b34';
const colors = {
  177: blue,
  138: '#d18b00',
  100: '#8152ae',
  120: '#cc5263',
  154: '#26755c',
  170: '#3668c4',
  190: '#b55f30',
  135: '#08778c',
  155: '#b4407c',
  163: '#506e28',
  176: '#6650bd',
  178: '#a3432e',
};
const colorFor = (r) => colors[r.number] || blue;
const titleFor = (r) => r.stops[0].name + ' → ' + r.stops.at(-1).name;
const badge = (r) => (
  <View
    style={{
      backgroundColor: colorFor(r),
      borderRadius: 8,
      paddingVertical: 4,
      paddingHorizontal: 10,
    }}
  >
    <Label weight={800} color="white" size={13}>
      {r.number}
    </Label>
  </View>
);

const gold = '#ffca40';
function Ticket({ t, trip, short }) {
  const next = t.route.stops[trip.next];
  const eta = trip.arrived ? 0 : next ? trip.eta(next) : null;
  const metrics = [
    ['ETA', eta, 'min'],
    ['Distance', trip.distance?.toFixed(1), 'km'],
    ['Speed', trip.speed?.toFixed(0), 'km/h'],
  ];
  return (
    <View style={styles.ticket}>
      <View style={{ height: short ? 88 : 108, justifyContent: 'center', paddingLeft: 18 }}>
        <View pointerEvents="none" style={{ position: 'absolute', right: -4, bottom: -2 }}>
          <BusArt number={t.route.number} width={short ? 137 : 163} />
        </View>
        <View style={{ width: '61%', gap: 4 }}>
          <View style={[row, { gap: 6 }]}>
            <Icon name="map-marker-radius-outline" size={16} />
            <Label weight={800} size={11} style={{ letterSpacing: 1.6 }}>
              {trip.arrived ? 'ARRIVED AT' : next ? 'NEXT STOP' : 'BUS STATUS'}
            </Label>
          </View>
          <Label
            weight={800}
            size={short ? 22 : 25}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ letterSpacing: -0.8 }}
          >
            {next?.name || (t.point ? 'Off route' : t.sharing ? 'Finding GPS…' : 'No live bus')}
          </Label>
        </View>
      </View>
      <View style={{ height: 1, justifyContent: 'center' }}>
        <View style={[row, { gap: 5, marginHorizontal: 13, overflow: 'hidden' }]}>
          {Array.from({ length: 50 }, (_, i) => (
            <View key={i} style={{ height: 1, width: 6, backgroundColor: '#c9942e' }} />
          ))}
        </View>
        <View style={[styles.notch, { left: -8 }]} />
        <View style={[styles.notch, { right: -8 }]} />
      </View>
      <View style={[row, { paddingVertical: short ? 10 : 14 }]}>
        {metrics.map(([label, val, unit], i) => (
          <View
            key={label}
            style={{
              flex: 1,
              alignItems: 'center',
              gap: 2,
              borderLeftWidth: i ? 1 : 0,
              borderColor: '#e6b244',
            }}
          >
            <Label size={11} color="#685125" weight={700}>
              {label}
            </Label>
            <View style={[row, { gap: 4, alignItems: 'baseline' }]}>
              <Label weight={800} size={short ? 18 : 21}>
                {val ?? '—'}
              </Label>
              <Label size={12} weight={700}>
                {unit}
              </Label>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function Brand({compact}) {
  return <View style={[row,{gap:10}]}>
    <View style={styles.logo}><Icon name="bus" color={ink} size={compact?24:27}/></View>
    <Label weight={800} size={compact?21:25} color="white" style={{letterSpacing:-1}}>Busline</Label>
  </View>
}

function RoutePicker({routes,choose,onAdmin}) {
  const {width}=useWindowDimensions();
  const small=width<720;
  const [term,setTerm]=useState('');
  const q=term.trim().toLowerCase();
  const groups=new Map();
  for (const r of routes){
    if (![r.number,r.busId,...r.stops.map(s=>s.name)].some(v=>v.toLowerCase().includes(q))) continue;
    if(!groups.has(r.number)) groups.set(r.number,[]);
    groups.get(r.number).push(r);
  }
  return <SafeAreaView style={styles.root}>
    <StatusBar style="light"/>
    <View style={[styles.mast,{height:small?60:72,paddingHorizontal:small?16:28,justifyContent:'space-between'}]}>
      <Brand compact={small}/>
      <Button label="Admin panel" onPress={onAdmin} style={{height:40}}>
        <Icon name="shield-account-outline" color={gold} size={19}/>
        <Label weight={700} color="white" size={13}>Admin panel</Label>
      </Button>
    </View>
    <ScrollView style={{backgroundColor:'#f4f6fa'}} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={{width:'100%',maxWidth:940,alignSelf:'center',padding:small?14:26,paddingBottom:42}}>
        <View style={[styles.ticket,{padding:small?16:25,gap:small?14:18}]}>
          <View pointerEvents="none" style={{position:'absolute',right:small?0:22,bottom:small?69:-4}}>
            <BusArt width={small?Math.min(144,width*.32):245} number="BUS"/>
          </View>
          <View style={{gap:5,width:small?'70%':'62%'}}>
            <View style={[row,{gap:5}]}>
              <Icon name="map-marker-outline" size={15}/>
              <Label weight={800} size={11} style={{letterSpacing:1.7}}>COLOMBO</Label>
            </View>
            <Label weight={800} size={small?23:33} style={{letterSpacing:-1}}>Choose your route</Label>
          </View>
          <View style={[styles.field,{backgroundColor:'white',width:small?'100%':'62%',borderWidth:0}]}>
            <Icon name="magnify" color={muted} size={22}/>
            <TextInput accessibilityLabel="Search routes and stops" placeholder="Route number or stop name" placeholderTextColor={muted} value={term} onChangeText={setTerm} autoCorrect={false} style={styles.input}/>
            {!!term&&<Button label="Clear search" onPress={()=>setTerm('')} hitSlop={8}><Icon name="close-circle" color={muted}/></Button>}
          </View>
        </View>
        <View style={[row,{justifyContent:'space-between',marginTop:22,marginBottom:12}]}>
          <Label weight={800} size={17}>Select a direction</Label>
          <Label color={muted} size={13}>{groups.size} {groups.size===1?'route':'routes'}</Label>
        </View>
        {!groups.size&&<Label color={muted}>{routes.length?'No matches. Try a different number or stop.':'No routes available. An administrator can add a route.'}</Label>}
        {Array.from(groups,([number,items])=>
          <View key={number} style={[row,styles.pickerRow]}>
            <View style={{width:small?55:72,paddingVertical:9,backgroundColor:colorFor(items[0]),borderRadius:12,alignItems:'center'}}>
              <Label weight={800} color="white" size={number.length>4?11:18}>{number}</Label>
            </View>
            <View style={{flex:1,flexDirection:small?'column':'row',flexWrap:'wrap'}}>
              {items.map((r,index)=>
                <Button key={r.busId} label={'Route '+number+' '+titleFor(r)} onPress={()=>choose(r)}
                  style={{width:small?'100%':'50%',paddingVertical:small?11:13,paddingHorizontal:small?0:17,
                    borderLeftWidth:!small&&index%2?1:0,borderTopWidth:small&&index?1:0,borderColor:line}}>
                  <Label style={{flex:1}} size={small?14:16} weight={800}>{titleFor(r)}</Label>
                  <Icon name="chevron-right" color={muted} size={19}/>
                </Button>)}
            </View>
          </View>)}
      </View>
    </ScrollView>
  </SafeAreaView>
}

function Masthead({ compact, driver, search, all, open, select, t }) {
  return (
    <View
      style={[
        styles.mast,
        { height: compact ? 60 : 74, paddingHorizontal: compact ? 16 : 26, gap: compact ? 10 : 26 },
      ]}
    >
      <Button label="Busline route picker" onPress={() => t.sharing ? select('route') : t.changeRoute(null)}>
        <Brand compact={compact}/>
      </Button>
      {!compact && (
        <View style={[row, { gap: 24, marginLeft: 26, height: '100%' }]}>
          {[
            ['Map', 'map-outline', () => select('route')],
            ['Routes', 'transit-connection-variant', all],
            ['Nearby', 'crosshairs-gps', () => open('Nearby stops')],
          ].map(([name, icon, action], i) => (
            <Button
              label={name}
              key={name}
              onPress={action}
              style={{
                height: '100%',
                paddingHorizontal: 6,
                borderBottomWidth: 3,
                borderBottomColor: i ? 'transparent' : gold,
                paddingTop: 3,
              }}
            >
              <Icon name={icon} size={19} color={i ? '#c9d3e7' : gold} />
              <Label color={i ? '#d5ddec' : gold} weight={800}>
                {name}
              </Label>
            </Button>
          ))}
        </View>
      )}
      <View style={{ flex: 1 }} />
      {compact && (
        <Button label="Search routes and stops" onPress={search} style={{ width: 36, height: 40 }}>
          <Icon name="magnify" color="white" size={24} />
        </Button>
      )}
      <Button
        label="Driver"
        onPress={driver}
        style={{
          paddingHorizontal: compact ? 9 : 15,
          height: 38,
          borderRadius: 11,
          borderWidth: 1,
          borderColor: '#506079',
        }}
      >
        <Icon name="steering" color={t.sharing ? gold : 'white'} size={20} />
        {!compact && (
          <Label color="white" weight={700} size={13}>
            {t.driverId ? 'Driver controls' : 'Driver login'}
          </Label>
        )}
      </Button>
      <Button label="More" onPress={() => open('More')} style={{ height: 40, width: 30 }}>
        <Icon name="menu" color="white" size={24} />
      </Button>
    </View>
  );
}

function MapArea({ t, trip, focus, select, compact, open }) {
  const pad = compact ? 12 : 22;
  const status = t.demo
    ? t.paused
      ? 'Demo paused'
      : 'Demo trip'
    : t.live
      ? 'Live GPS'
      : t.connected
        ? 'Waiting for GPS'
        : 'Offline';
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      <RouteMap
        key={t.route.busId}
        route={t.route}
        point={t.point}
        trip={trip}
        focus={focus}
        changeFocus={select}
        compact={compact}
        tint={blue}
      />
      <View
        style={[
          floating,
          row,
          {
            position: 'absolute',
            left: pad,
            top: pad,
            height: compact ? 39 : 44,
            paddingLeft: 14,
            paddingRight: 9,
            gap: 7,
          },
        ]}
      >
        <View
          style={[styles.dot, { backgroundColor: t.demo ? '#eea410' : t.live ? '#099668' : muted }]}
        />
        <Label weight={800} size={13}>
          {status}
        </Label>
        {t.demo && (
          <>
            <View style={{ height: 18, width: 1, backgroundColor: line, marginHorizontal: 2 }} />
            <Button
              label={t.paused ? 'Resume demo' : 'Pause demo'}
              style={styles.ctrl}
              onPress={t.togglePause}
            >
              <Icon name={t.paused ? 'play' : 'pause'} size={18} />
            </Button>
            <Button label="Restart demo" style={styles.ctrl} onPress={t.restart}>
              <Icon name="restart" size={18} />
            </Button>
          </>
        )}
      </View>
      <Button
        label="Fit route to map"
        onPress={() => select('route')}
        style={[
          floating,
          {
            position: 'absolute',
            right: pad,
            top: pad,
            width: compact ? 39 : 44,
            height: compact ? 39 : 44,
          },
        ]}
      >
        <Icon name="fit-to-screen-outline" size={22} />
      </Button>
      {compact && (
        <Button
          label="Nearby"
          onPress={() => open('Nearby stops')}
          style={[
            floating,
            { position: 'absolute', right: pad, top: pad + 46, width: 39, height: 39 },
          ]}
        >
          <Icon name="crosshairs-gps" size={20} />
        </Button>
      )}
      {typeof focus === 'number' && t.route.stops[focus] && (
        <Button
          label="Clear selected stop"
          style={[
            floating,
            {
              position: 'absolute',
              bottom: compact ? 31 : 36,
              alignSelf: 'center',
              padding: 12,
              maxWidth: '62%',
            },
          ]}
          onPress={() => select('route')}
        >
          <Icon name="map-marker" size={17} />
          <Label numberOfLines={1} weight={800} style={{ flexShrink: 1 }}>
            {t.route.stops[focus].name}
          </Label>
          <Icon name="close" size={17} />
        </Button>
      )}
    </View>
  );
}

function Nearby({ routes, choose }) {
  const [position, setPosition] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function locate() {
    setError('');
    setPending(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw Error();
      const result = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setPosition(result.coords);
    } catch {
      setError('Location unavailable. Check location permissions or use search.');
    } finally {
      setPending(false);
    }
  }
  if (!position)
    return (
      <View style={{ gap: 18 }}>
        <Label color={muted}>
          Use your location once to find the closest stops. Your location stays on this device.
        </Label>
        {!!error && <Label color={coral}>{error}</Label>}
        <Button label="Use my location" style={styles.primary} disabled={pending} onPress={locate}>
          <Icon name="crosshairs-gps" color="white" />
          <Label weight={800} color="white">
            {pending ? 'Locating…' : 'Use my location'}
          </Label>
        </Button>
      </View>
    );
  const nearest = routes
    .flatMap((r) =>
      r.stops.map((s, i) => ({
        s,
        i,
        r,
        km: Math.hypot(
          (s.latitude - position.latitude) * 111.2,
          (s.longitude - position.longitude) * 110.4,
        ),
      })),
    )
    .sort((a, b) => a.km - b.km);
  return (
    <ScrollView>
      {nearest.slice(0, 14).map(({ s, i, r, km }) => (
        <Button
          key={r.busId + '-' + i}
          label={s.name + ' on ' + titleFor(r)}
          style={styles.result}
          onPress={() => choose(r, i)}
        >
          {badge(r)}
          <View style={{ flex: 1 }}>
            <Label weight={800}>{s.name}</Label>
            <Label color={muted} size={12}>
              {titleFor(r)}
            </Label>
          </View>
          <Label color={blue} size={13}>
            {km.toFixed(1)} km
          </Label>
        </Button>
      ))}
    </ScrollView>
  );
}

function Tracker({ onAdmin }) {
  const { width, height } = useWindowDimensions();
  const compact = width < 840;
  const short = height < 780 || width < 380;

  const panelWidth = compact ? width : Math.min(430, Math.max(370, width * 0.33));
  const t = useTracker();
  const { route, routes } = t;
  const [focus, changeFocus] = useState('route');
  const [sheet, setSheet] = useState('');
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [filter, setFilter] = useState('All');
  const target = React.useRef(null);
  const busId = route?.busId;
  useEffect(() => {
    changeFocus(busId && target.current?.id === busId ? target.current.index : 'route');
  }, [busId]);
  useEffect(() => {
    if (t.driverId && sheet === 'Driver login') setSheet('');
    if (!t.driverId && sheet === 'Driver controls') setSheet(t.driver ? 'Driver login' : '');
  }, [t.driverId, sheet]);
  if (!route) return <RoutePicker routes={routes} choose={choose} onAdmin={onAdmin}/>;
  const trip = route.tripFor(t.point);
  const { number, stops } = route;
  const reverse = routes.find(
    (r) =>
      r.number === number &&
      r.stops[0].name === stops.at(-1).name &&
      r.stops.at(-1).name === stops[0].name,
  );
  function open(name) {
    setQuery('');
    setFilter('All');
    setSheet(name);
  }
  function choose(r, index = 'route') {
    if (t.sharing && r !== route) return;
    target.current = { id: r.busId, index };
    t.changeRoute(r);
    changeFocus(index);
    setSheet('');
    setCollapsed(false);
  }
  function select(i) {
    changeFocus(i);
    setSheet('');
  }
  const q = query.trim().toLowerCase();
  const matches = (t.sharing ? [route] : routes).flatMap((r) => {
    const results = [];
    const line = [
      r.number,
      r.busId,
      ...(filter === 'Routes' ? [r.stops[0].name, r.stops.at(-1).name] : []),
    ].some((v) => v.toLowerCase().includes(q));
    if (filter !== 'Stops' && line) results.push({ r, index: 'route' });
    if (filter === 'Stops' || (filter === 'All' && q && !line)) {
      r.stops.forEach((s, index) => {
        if (s.name.toLowerCase().includes(q)) results.push({ r, index });
      });
    }
    return results;
  });
  const showStops = () => open('Route stops');
  const search = () => open('Search');
  const all = () => open('All routes');
  const driver = () => {
    if (!t.driver) t.switchRole(true);
    setCollapsed(false);
    if (!t.driverId) open('Driver login');
    else open('Driver controls');
  };
  function close() {
    if (sheet === 'Driver login' && !t.driverId) t.switchRole(false);
    setSheet('');
  }

  const heading = (
    <View style={[row, { gap: 9 }]}>
      <Button
        label="Select route"
        onPress={all}
        style={{ flex: 1, gap: 11, justifyContent: 'flex-start' }}
      >
        <View
          style={{
            minWidth: 51,
            height: compact ? 42 : 47,
            paddingHorizontal: 7,
            backgroundColor: ink,
            borderRadius: 12,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Label size={number.length > 4 ? 13 : 19} weight={800} color={gold}>
            {number}
          </Label>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={[row, { gap: 5 }]}>
            <Label
              numberOfLines={1}
              weight={800}
              size={compact ? 15 : 17}
              style={{ letterSpacing: -0.5, flexShrink: 1 }}
            >
              {titleFor(route)}
            </Label>
            <Icon name="chevron-down" size={17} />
          </View>
          <Label size={12} color={muted}>
            {busId} · {stops.length} stops · {route.approximate ? '~' : ''}
            {route.length.toFixed(1)} km
          </Label>
        </View>
      </Button>
      {reverse && !t.sharing && (
        <Button label="Reverse direction" onPress={() => choose(reverse)} style={styles.tools}>
          <Icon name="swap-horizontal" size={23} />
        </Button>
      )}
    </View>
  );
  const controls = (
    <View style={[row, { gap: 10 }]}>
      {compact && (
        <Button
          label="Route stops"
          onPress={showStops}
          style={[styles.action, { borderWidth: 1, borderColor: line }]}
        >
          <Icon name="format-list-bulleted" size={18} />
          <Label weight={800} size={13}>
            Stops
          </Label>
        </Button>
      )}
      {t.driverId ? (
        <Button
          label="Driver controls"
          onPress={driver}
          style={[styles.action, { backgroundColor: ink }]}
        >
          <Icon name="broadcast" color={gold} />
          <Label weight={800} color="white" size={13}>
            {t.sharing ? 'GPS on' : 'Driver controls'}
          </Label>
        </Button>
      ) : t.point ? (
        <Button
          label={focus === 'bus' ? 'Stop following' : 'Follow bus'}
          onPress={() => select(focus === 'bus' ? 'route' : 'bus')}
          style={[styles.action, { backgroundColor: focus === 'bus' ? blue : ink }]}
        >
          <Icon
            name={focus === 'bus' ? 'crosshairs-gps' : 'navigation-variant'}
            color={gold}
            size={18}
          />
          <Label color="white" weight={800} size={14}>
            {focus === 'bus' ? 'Following bus' : 'Follow bus'}
          </Label>
        </Button>
      ) : (
        <Button
          label="Preview trip"
          style={[styles.action, { backgroundColor: ink }]}
          onPress={t.previewTrip}
        >
          <Icon name="play" color={gold} />
          <Label weight={800} color="white">
            Preview trip
          </Label>
        </Button>
      )}
    </View>
  );
  const map = (
    <MapArea t={t} trip={trip} focus={focus} select={select} compact={compact} open={open} />
  );
  const ticket = <Ticket t={t} trip={trip} short={short} />;
  const note = route.approximate && (
    <Label size={12} color={muted}>
      Some segments are straight lines. Distance and ETA are estimates.
    </Label>
  );
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <Masthead
        compact={compact}
        t={t}
        select={select}
        driver={driver}
        search={search}
        all={all}
        open={open}
      />
      {compact ? (
        <View style={{ flex: 1, backgroundColor: 'white' }}>
          <View style={{ paddingHorizontal: 15, paddingVertical: 12 }}>{heading}</View>
          {map}
          <View
            style={{
              paddingHorizontal: 15,
              paddingBottom: 12,
              gap: 10,
              backgroundColor: 'white',
              boxShadow: '0 -3px 14px #142a4714',
            }}
          >
            <Button
              label={collapsed ? 'Expand trip' : 'Collapse trip'}
              onPress={() => setCollapsed(!collapsed)}
              style={{ height: 19, marginBottom: -7 }}
            >
              <View style={{ width: 38, height: 4, borderRadius: 4, backgroundColor: '#ced4dd' }} />
            </Button>
            {!collapsed && height > 530 && (
              <>
                {ticket}
                {note}
              </>
            )}
            {controls}
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flex: 1 }}>
          <View
            style={{
              width: panelWidth,
              backgroundColor: 'white',
              zIndex: 1,
              boxShadow: '3px 0 20px #0f234512',
            }}
          >
            <ScrollView
              key={busId}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: short ? 21 : 24,
                paddingVertical: short ? 18 : 24,
                gap: short ? 15 : 20,
                flexGrow: 1,
              }}
            >
              <Button label="Search routes and stops" onPress={search} style={styles.search}>
                <Icon name="magnify" color={muted} size={22} />
                <Label color={muted} weight={600}>
                  Search routes and stops
                </Label>
              </Button>
              {heading}
              <View style={{ gap: 10 }}>
                {ticket}
                {note}
                {controls}
              </View>
              <StopList
                stops={stops}
                trip={trip}
                focus={focus}
                changeFocus={select}
                compact={compact}
                tight={short}
              />
            </ScrollView>
          </View>
          {map}
        </View>
      )}
      <Modal transparent visible={!!sheet} animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <Button label="Dismiss" onPress={close} style={StyleSheet.absoluteFill} />
          <View
            style={[styles.dialog, { maxHeight: '94%', width: '100%', padding: short ? 17 : 23 }]}
          >
            <View style={[row, { justifyContent: 'space-between' }]}>
              <Label weight={800} size={22}>
                {sheet}
              </Label>
              <Button label="Close" onPress={close} style={styles.tools}>
                <Icon name="close" />
              </Button>
            </View>
            {sheet === 'Search' || sheet === 'All routes' ? (
              <>
                <View style={styles.field}>
                  <Icon name="magnify" color={muted} />
                  <TextInput
                    autoFocus={sheet === 'Search'}
                    accessibilityLabel="Search stops and routes"
                    value={query}
                    placeholder="Search stops or route number"
                    placeholderTextColor={muted}
                    onChangeText={setQuery}
                    style={[styles.input, { outlineWidth: 0 }]}
                  />
                  {!!query && (
                    <Button label="Clear search" onPress={() => setQuery('')}>
                      <Icon name="close-circle" color={muted} />
                    </Button>
                  )}
                </View>
                <View style={[row, { gap: 8 }]}>
                  {['All', 'Stops', 'Routes'].map((k) => (
                    <Button
                      key={k}
                      label={k}
                      onPress={() => setFilter(k)}
                      style={{
                        paddingVertical: 8,
                        paddingHorizontal: 16,
                        borderRadius: 20,
                        backgroundColor: k === filter ? ink : '#eef3f4',
                      }}
                    >
                      <Label color={k === filter ? 'white' : ink} weight={700}>
                        {k}
                      </Label>
                    </Button>
                  ))}
                </View>
                {t.sharing && <Label color={muted}>Stop sharing before switching routes.</Label>}
                <ScrollView keyboardShouldPersistTaps="handled" key={query + filter}>
                  {!matches.length && <Label color={muted}>No matching stops or routes.</Label>}
                  {matches.map(({ r, index }) => (
                    <Button
                      key={r.busId + '-' + index}
                      label={
                        (r.stops[index] ? r.stops[index].name + ' · ' : '') +
                        titleFor(r) +
                        ' ' +
                        r.number
                      }
                      onPress={() => choose(r, index)}
                      style={styles.result}
                    >
                      {badge(r)}
                      <View style={{ flex: 1, gap: 4 }}>
                        <Label weight={800}>{r.stops[index]?.name || titleFor(r)}</Label>
                        <Label size={12} color={muted}>
                          {r.stops[index]
                            ? r.number + ' · ' + titleFor(r)
                            : r.busId +
                              ' · ' +
                              r.stops.length +
                              ' stops · ' +
                              r.length.toFixed(1) +
                              ' km'}
                        </Label>
                      </View>
                      <Icon name={route === r ? 'check-circle' : 'chevron-right'} color={blue} />
                    </Button>
                  ))}
                </ScrollView>
              </>
            ) : sheet === 'Nearby stops' ? (
              <Nearby routes={t.sharing ? [route] : routes} choose={choose} />
            ) : (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
                contentContainerStyle={{ gap: 15 }}
              >
                {sheet === 'Route stops' ? (
                  <>
                    <View style={[row, { gap: 9 }]}>
                      {badge(route)}
                      <Label weight={800} style={{ flex: 1 }}>
                        {titleFor(route)}
                      </Label>
                    </View>
                    <Label color={muted} size={13}>
                      {t.demo ? 'Demo trip' : t.live ? 'Live GPS' : 'No live bus'} ·{' '}
                      {route.length.toFixed(1)} km
                      {trip.speed !== null ? ' · ' + trip.speed.toFixed(0) + ' km/h' : ''}
                    </Label>
                    <StopList
                      stops={stops}
                      trip={trip}
                      focus={focus}
                      changeFocus={select}
                      compact={compact}
                      tight={short}
                    />
                  </>
                ) : sheet === 'Driver login' ? (
                  <DriverLogin tracker={t} onAdmin={onAdmin} />
                ) : sheet === 'Driver controls' ? (
                  <DriverPanel tracker={{ ...t, closeDriver: close }} />
                ) : sheet === 'More' ? (
                  <>
                    {[
                      ['map-outline', 'All routes', all],
                      ['crosshairs-gps', 'Nearby stops', () => open('Nearby stops')],
                      ['steering', 'Driver', driver],
                      ['shield-key-outline', 'Admin panel', onAdmin],
                      ['information-outline', 'About Busline', () => open('About Busline')],
                    ].map(([icon, label, action]) => (
                      <Button
                        key={label}
                        label={label}
                        onPress={action}
                        disabled={t.sharing && label === 'Admin panel'}
                        style={styles.result}
                      >
                        <Icon name={icon} color={blue} />
                        <Label weight={800} style={{ flex: 1 }}>
                          {label}
                        </Label>
                        <Icon name="chevron-right" />
                      </Button>
                    ))}
                  </>
                ) : (
                  <>
                    <Label color={muted}>
                      Search for a stop or a route number. Use the arrows beside your route to
                      reverse direction, or tap a stop on the map to zoom in.
                    </Label>
                    <Label color={muted}>
                      A demo trip simulates a moving bus. Live GPS replaces it when a driver shares
                      their position. Live positions expire after 45 seconds without updates.
                    </Label>
                    <Label color={muted}>
                      Road paths are estimates. Arrival times use current speed and distance,
                      excluding traffic and waiting time. Stop distances are measured from{' '}
                      {stops[0].name}.
                    </Label>
                    <Label color={blue} weight={800}>
                      {t.connected ? 'Tracking server connected' : 'Tracking server offline'}
                    </Label>
                  </>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  const [admin, setAdmin] = useState(
    () => typeof window !== 'undefined' && window.location?.pathname === '/admin',
  );
  const [loaded, error] = useFonts({
    m600: Manrope_600SemiBold,
    m700: Manrope_700Bold,
    m800: Manrope_800ExtraBold,
    ...MaterialCommunityIcons.font,
  });
  if (!loaded && !error) return null;
  return (
    <SafeAreaProvider>
      {admin ? (
        <AdminPanel
          onExit={() => {
            if (typeof window !== 'undefined' && window.location?.pathname === '/admin')
              window.history.replaceState(null, '', '/');
            setAdmin(false);
          }}
        />
      ) : (
        <Tracker onAdmin={() => setAdmin(true)} />
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  pickerRow:{backgroundColor:'white',paddingVertical:6,paddingHorizontal:14,gap:14,borderRadius:16,borderColor:line,borderWidth:1,marginBottom:9},
  field: {
    ...row,
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderColor: '#d9e1ed',
    borderWidth: 1,
    backgroundColor: '#f6f9f9',
  },
  input: { flex: 1, height: 46, fontFamily: 'm600', fontSize: 14, color: ink },
  root: { flex: 1, backgroundColor: ink },

  mast: { ...row, backgroundColor: ink },
  logo: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: gold,
    height: 38,
    width: 38,
    borderRadius: 12,
  },
  ticket: { backgroundColor: '#ffda74', borderRadius: 18, overflow: 'hidden' },
  notch: {
    height: 16,
    width: 16,
    position: 'absolute',
    borderRadius: 10,
    backgroundColor: 'white',
  },
  tools: { width: 39, height: 39, borderRadius: 12, backgroundColor: '#edf1f6' },
  ctrl: { width: 28, height: 35 },
  search: {
    backgroundColor: '#f3f6fa',
    borderWidth: 1,
    borderColor: line,
    height: 46,
    borderRadius: 13,
    justifyContent: 'flex-start',
    paddingHorizontal: 14,
    gap: 10,
  },
  action: { flex: 1, height: 44, borderRadius: 12 },
  result: { gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderColor: line },
  dot: { height: 8, width: 8, borderRadius: 4 },
  stop: {
    paddingHorizontal: 10,
    borderRadius: 12,
    flexGrow: 1,
    maxHeight: 74,
    marginHorizontal: -9,
    gap: 9,
  },
  track: { alignSelf: 'stretch', width: 24, alignItems: 'center', justifyContent: 'center' },
  trackLine: { position: 'absolute', width: 2, backgroundColor: '#d9e1ed', height: '51%' },
  check: {
    width: 17,
    height: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: blue,
  },
  stopDot: {
    borderRadius: 9,
    width: 13,
    height: 13,
    borderWidth: 2.5,
    borderColor: '#a8b7ce',
    backgroundColor: 'white',
  },
  nextDot: {
    borderColor: blue,
    borderWidth: 4,
    width: 17,
    height: 17,
    boxShadow: '0 0 0 4px #cedcff',
  },
  next: { backgroundColor: blue, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  primary: { height: 46, backgroundColor: blue, borderRadius: 12 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(11,23,45,.42)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  dialog: { maxWidth: 455, padding: 24, gap: 16, backgroundColor: 'white', borderRadius: 22 },
});
