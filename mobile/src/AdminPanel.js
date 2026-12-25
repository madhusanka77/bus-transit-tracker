import React, { useEffect, useRef, useState } from 'react';
import { View, ScrollView, TextInput, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { connect as io } from './transport';
import { serverUrl } from './useTracker';
import RouteAdmin from './RouteAdmin';
import { blue, ink, muted, line, row, Button, Icon, Label, floating } from './ui';

const red = '#bb303b';
export default function AdminPanel({ onExit }) {
  const socket = useRef(null);
  const [catalog, setCatalog] = useState([]);
  const [section, setSection] = useState('Drivers');
  const [online, setOnline] = useState(false);
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [created, setCreated] = useState(null);
  const [remove, setRemove] = useState(null);
  const request = useRef(0);

  function clear(message = '') {
    request.current++;
    setSession(null);
    setSection('Drivers');
    setError(message);
    setBusy(false);
    setId('');
    setPassword('');
    setCreated(null);
    setRemove(null);
  }
  useEffect(() => {
    const url = serverUrl();
    if (!url) {
      setError('Configure a secure HTTPS server URL to connect.');
      return;
    }
    const client = io(url, { forceNew: true });
    socket.current = client;
    client.on('routeCatalog', setCatalog);
    client.on('connect', () => setOnline(true));
    client.on('disconnect', () => {
      setOnline(false);
      clear('Connection lost. Sign in again.');
    });
    client.on('adminExpired', () => clear('Session ended. Sign in again.'));
    return () => {
      request.current++;
      client.removeAllListeners();
      client.disconnect();
    };
  }, []);

  function submit(action) {
    if (!online || busy) return;
    const login = action === 'login';
    const key = ++request.current;
    const data = { id: id.trim().toLowerCase() };
    if (login) data.password = password;
    else {
      data.action = action;
      if (action === 'remove') data.id = remove;
    }
    setBusy(true);
    setError('');
    setPassword('');
    socket.current.timeout(12000).emit(login ? 'adminLogin' : 'manageDrivers', data, (err, result) => {
      if (key !== request.current) return;
      if (err || !result || result.expired) {
        socket.current.emit('adminLogout');
        clear('Sign in again to check the current driver list.');
        return;
      }
      setBusy(false);
      if (result.drivers) setSession({ name: session?.name || result.id, drivers: result.drivers });
      setRemove(null);
      if (result.error) return setError(result.error);
      if (result.password) setCreated({ id: result.id, password: result.password });
      if (login || action === 'add') setId('');
    });
  }
  const field = (label, secret = false) => (
    <View style={{ gap: 7 }}>
      <Label size={13} weight={800}>
        {label}
      </Label>
      <TextInput
        accessibilityLabel={label}
        placeholder={secret ? 'Enter password' : session ? 'e.g. driver01' : 'Enter admin ID'}
        placeholderTextColor={muted}
        autoCorrect={false}
        autoCapitalize="none"
        editable={!busy}
        secureTextEntry={secret}
        autoComplete={secret ? 'current-password' : session ? 'off' : 'username'}
        value={secret ? password : id}
        onChangeText={secret ? setPassword : setId}
        maxLength={secret ? 128 : 32}
        style={s.input}
      />
    </View>
  );
  function actionButton(action, label, disabled = false) {
    return (
      <Button
        label={label}
        disabled={!online || busy || disabled}
        onPress={() => submit(action)}
        style={[s.primary, action === 'remove' && { backgroundColor: red }]}
      >
        <Icon
          name={
            action === 'login'
              ? 'lock-open-outline'
              : action === 'add'
                ? 'account-plus-outline'
                : 'account-remove-outline'
          }
          color="white"
        />
        <Label color="white" weight={800}>
          {busy ? 'Please wait…' : label}
        </Label>
      </Button>
    );
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f4f6fa' }}>
      <View style={[row, s.header]}>
        <Button label="Back to tracker" onPress={onExit}>
          <Icon name="arrow-left" color={blue} />
          <Label color={blue} weight={800}>
            Busline
          </Label>
        </Button>
        {session ? (
          <Button
            label="Sign out"
            onPress={() => {
              socket.current.emit('adminLogout');
              clear();
            }}
          >
            <Icon name="logout" size={18} />
            <Label>Sign out</Label>
          </Button>
        ) : (
          <Label color={muted} size={13}>
            Admin panel
          </Label>
        )}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 18,
          flexGrow: 1,
          justifyContent: session ? 'flex-start' : 'center',
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: session ? 640 : 420,
            alignSelf: 'center',
            gap: 18,
            paddingVertical: 14,
          }}
        >
          {session && (
            <View style={[row, { backgroundColor: '#e5ebf4', padding: 4, borderRadius: 14 }]}>
              {['Drivers', 'Routes'].map((tab) => (
                <Button
                  key={tab}
                  label={tab}
                  disabled={busy || !!created || !!remove}
                  onPress={() => {
                    setError('');
                    setSection(tab);
                  }}
                  style={{
                    flex: 1,
                    height: 44,
                    borderRadius: 11,
                    backgroundColor: tab === section ? 'white' : 'transparent',
                  }}
                >
                  <Icon
                    name={tab === 'Drivers' ? 'steering' : 'map-outline'}
                    color={section === tab ? blue : muted}
                  />
                  <Label weight={800} color={section === tab ? blue : muted}>
                    {tab}
                  </Label>
                </Button>
              ))}
            </View>
          )}
          {session && section === 'Routes' ? (
            <RouteAdmin catalog={catalog} socket={socket.current} />
          ) : (
            <View style={s.card}>
              <View style={[row, { gap: 12 }]}>
                <View style={s.icon}>
                  <Icon name="shield-account-outline" color={blue} size={27} />
                </View>
                <View style={{ flex: 1 }}>
                  <Label weight={800} size={22}>
                    {session ? 'Manage drivers' : 'Admin login'}
                  </Label>
                  <Label size={13} color={muted}>
                    {session ? 'Signed in as ' + session.name : 'Manage drivers and routes'}
                  </Label>
                </View>
              </View>
              {!session ? (
                <>
                  {field('Admin ID')}
                  {field('Password', true)}
                  {actionButton('login', 'Sign in', !id.trim() || !password)}
                </>
              ) : created ? (
                <View style={s.notice}>
                  <Label weight={800}>Driver added · {created.id}</Label>
                  <Label size={13}>
                    Save this password now and give it privately to the driver. It appears only once.
                  </Label>
                  <Label selectable color={blue} size={17} weight={800}>
                    {created.password}
                  </Label>
                  <Button label="Done" style={s.primary} onPress={() => setCreated(null)}>
                    <Label color="white">Done</Label>
                  </Button>
                </View>
              ) : remove ? (
                <View style={s.notice}>
                  <Label weight={800} size={18}>
                    Remove {remove}?
                  </Label>
                  <Label>This ends any active trip for this driver and removes their login.</Label>
                  {actionButton('remove', 'Confirm removal')}
                  <Button
                    label="Cancel"
                    disabled={busy}
                    onPress={() => setRemove(null)}
                    style={{ height: 36 }}
                  >
                    <Label>Cancel</Label>
                  </Button>
                </View>
              ) : (
                <>
                  {field('New driver ID')}
                  <Label color={muted} size={12}>
                    Use 3–32 letters, numbers, underscores or hyphens. A password will be generated.
                  </Label>
                  {actionButton('add', 'Add driver', !id.trim())}
                </>
              )}
              {(!online || error) && (
                <Label accessibilityLiveRegion="polite" color={red}>
                  {error || 'Connecting to server…'}
                </Label>
              )}
            </View>
          )}
          {session && section === 'Drivers' && !remove && !created && (
            <View style={s.card}>
              <View style={[row, { justifyContent: 'space-between' }]}>
                <Label weight={800} size={16}>
                  Authorized drivers ({session.drivers.length})
                </Label>
                <Button label="Refresh drivers" disabled={busy} onPress={() => submit('list')}>
                  <Icon name="refresh" color={blue} />
                </Button>
              </View>
              {!session.drivers.length && (
                <Label color={muted}>No drivers yet. Add the first driver above.</Label>
              )}
              {session.drivers.map((name) => (
                <View
                  key={name}
                  style={[row, { gap: 10, borderTopWidth: 1, borderColor: line, paddingTop: 12 }]}
                >
                  <Icon name="steering" color={muted} />
                  <Label style={{ flex: 1 }} weight={700}>
                    {name}
                  </Label>
                  <Button
                    label={'Remove ' + name}
                    disabled={busy}
                    style={{ minHeight: 36 }}
                    onPress={() => {
                      setRemove(name);
                      setError('');
                    }}
                  >
                    <Icon name="trash-can-outline" color={red} size={18} />
                    <Label color={red} size={13}>
                      Remove
                    </Label>
                  </Button>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  header: {
    backgroundColor: 'white',
    paddingHorizontal: 22,
    height: 66,
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderColor: line,
  },
  card: { ...floating, padding: 22, gap: 16, borderRadius: 18 },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#e7eeff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: { backgroundColor: '#edf2fb', padding: 14, borderRadius: 12, gap: 12 },
  input: {
    height: 46,
    fontFamily: 'm600',
    color: ink,
    backgroundColor: '#f6f9f9',
    borderColor: line,
    borderWidth: 1,
    paddingHorizontal: 14,
    borderRadius: 11,
  },
  primary: { backgroundColor: blue, height: 46, borderRadius: 12 },
});
