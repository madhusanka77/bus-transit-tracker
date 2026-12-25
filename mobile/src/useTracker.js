import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { connect as io } from './transport';
import { routes, fromCatalog } from './route';

export function serverUrl() {
  const endpoint = process.env.EXPO_PUBLIC_SERVER_URL;
  if (endpoint) {
    try {
      const url = new URL(endpoint);
      if (url.username || url.password || url.search || url.hash || url.pathname !== '/')
        return null;
      if (url.protocol === 'https:') return url.origin;
      if (
        (Platform.OS === 'web' || __DEV__) &&
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      )
        return url.origin;
    } catch {
      return null;
    }
    return null;
  }
  if (Platform.OS === 'web') {
    const { hostname, port, origin, protocol } = window.location;
    if (protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(hostname))
      return null;
    return port === '8081' || port === '8082' ? protocol + '//' + hostname + ':5000' : origin;
  }
  if (!__DEV__) return null;
  return Platform.OS === 'android' ? 'http://10.0.2.2:5000' : 'http://localhost:5000';
}

async function watch(onFix, onError) {
  if (Platform.OS === 'web') {
    if (!navigator.geolocation || !window.isSecureContext)
      throw Error('Use HTTPS or localhost for GPS.');
    const id = navigator.geolocation.watchPosition(onFix, onError, {
      enableHighAccuracy: true,
      timeout: 20000,
    });
    return { remove: () => navigator.geolocation.clearWatch(id) };
  }
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw Error('Allow location access in Settings and try again.');
  return Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.High,
      timeInterval: 3000,
      distanceInterval: 0,
    },
    onFix,
    onError,
  );
}

function demoStart(route) {
  if (!route || route.stops.length === 2) return (route?.length || 0) * 0.25;
  return Math.max(route.stops[1].km, route.stops[2].km - 2.4);
}

export function useTracker() {
  const [catalog, setCatalog] = useState(routes);
  const [selected, setSelected] = useState(null);
  const route = catalog.find((r) => r.busId === selected);
  const { length, positionAt, busId } = route || {};
  const initialKm = demoStart(route);
  const publishing = useRef(null);
  const socket = useRef(null);
  const session = useRef(null);
  const [connected, setConnected] = useState(false);
  const [feeds, setFeeds] = useState({});
  const live = feeds[busId];
  const [driver, setDriver] = useState(false);
  const [driverId, setDriverId] = useState(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const attempt = useRef(0);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(true);
  const [paused, setPaused] = useState(false);
  const [km, setKm] = useState(initialKm);
  const demo = !!route && preview && !live && !driver;

  const stop = useCallback((message = '') => {
    const active = session.current;
    session.current = null;
    publishing.current = null;
    active?.watch?.remove();
    if (active && socket.current?.connected) socket.current.emit('stopTracking');
    setSharing(false);
    setError(message);
  }, []);

  const logout = useCallback(
    (message = '') => {
      attempt.current++;
      stop(message);
      setDriverId(null);
      setLoggingIn(false);
      if (socket.current?.connected) socket.current.emit('driverLogout');
    },
    [stop],
  );

  function login(id, password) {
    const client = socket.current;
    if (!client?.connected || loggingIn) return;
    const request = ++attempt.current;
    setLoggingIn(true);
    setError('');
    client
      .timeout(10000)
      .emit('driverLogin', { id: id.trim().toLowerCase(), password }, (err, result) => {
        if (request !== attempt.current) return;
        if (err || !result?.ok) return logout(result?.error || 'Login timed out. Try again.');
        setLoggingIn(false);
        setDriverId(result.id);
      });
  }

  useEffect(() => {
    const url = serverUrl();
    if (!url) {
      setError('Configure a secure HTTPS server URL to connect.');
      return;
    }
    const client = io(url, { reconnectionDelayMax: 8000 });
    socket.current = client;
    client.on('connect', () => setConnected(true));
    client.on('disconnect', () => {
      setConnected(false);
      setFeeds({});
      logout('Connection lost. Sign in again when connected.');
    });
    client.on('driverExpired', () =>
      logout('Driver access ended. Sign in again or contact your dispatcher.'),
    );
    client.on('routeCatalog', (items) => {
      if (publishing.current && !items.some((r) => r.busId === publishing.current))
        stop('This direction was removed.');
      setCatalog(items.map(fromCatalog));
    });
    client.onAny((event, point) => {
      const [kind, id] = event.split(':');
      if (kind === 'busLocation') {
        setFeeds((prev) => ({ ...prev, [id]: point }));
      } else if (kind === 'busStopped') {
        setFeeds((prev) => ({ ...prev, [id]: null }));
        if (publishing.current === id) stop('GPS signal expired. Start sharing again.');
      }
    });
    return () => {
      client.removeAllListeners();
      client.offAny();
      stop();
      client.disconnect();
    };
  }, [stop, logout]);

  useEffect(() => {
    if (selected && !route) setSelected(null);
  }, [route, selected]);

  useEffect(() => {
    if (live) setPreview(false);
    if (!demo || paused) return;
    const timer = setInterval(
      () => setKm((k) => (k >= length ? 0 : Math.min(length, k + 32 / 3600))),
      1000,
    );
    return () => clearInterval(timer);
  }, [demo, paused, live, length]);

  async function start() {
    const client = socket.current;
    if (!driverId || session.current || !client?.connected) return;
    const active = {};
    session.current = active;
    publishing.current = busId;
    setSharing(true);
    setError('');
    const fail = (message) => {
      if (session.current === active) stop(message);
    };
    try {
      const subscription = await watch(
        ({ coords }) => {
          if (session.current !== active || !client.connected) return;
          const { latitude, longitude, speed, heading } = coords;
          client.timeout(8000).emit(
            'updateLocation',
            {
              busId,
              route: route.number,
              latitude,
              longitude,
              speed,
              heading,
            },
            (err, result) => {
              if (err || result?.error) fail(result?.error || 'Server did not respond. Try again.');
            },
          );
        },
        () => fail('GPS unavailable. Check location permissions and try again.'),
      );
      if (session.current === active) active.watch = subscription;
      else subscription.remove();
    } catch (err) {
      fail(err.message || 'Could not start GPS.');
    }
  }

  return {
    route,
    routes: catalog,
    changeRoute(next) {
      if (session.current || next === route) return;
      setSelected(next?.busId ?? null);
      setKm(demoStart(next));
      setPreview(true);
      setPaused(false);
      setError('');
    },
    connected,
    driver,
    driverId,
    loggingIn,
    login,
    logout: () => logout(),
    sharing,
    error,
    demo,
    paused,
    live,
    point: demo ? { ...positionAt(km), speed: 32 / 3.6 } : live,
    switchRole(value) {
      if (value !== driver) {
        logout();
        setDriver(value);
      }
    },
    toggleShare: () => (sharing ? stop() : start()),
    togglePause: () => setPaused((p) => !p),
    restart() {
      setKm(0);
      setPaused(false);
    },
    previewTrip() {
      setPreview(true);
      setKm(initialKm);
      setPaused(false);
    },
  };
}
