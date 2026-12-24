import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

import { Icon } from './ui';

export default function RouteMap({
  route: { path, stops, busId },
  point,
  trip,
  focus,
  changeFocus,
  inset = 0,
  tint: blue,
}) {
  const map = useRef(null);
  const [ready, setReady] = useState(false);
  const target = focus === 'bus' ? point : stops[focus];
  useEffect(() => {
    if (!ready || focus === 'manual') return;
    if (target) {
      map.current?.animateToRegion(
        {
          latitude: target.latitude,
          longitude: target.longitude,
          latitudeDelta: 0.023,
          longitudeDelta: 0.023,
        },
        450,
      );
    } else {
      map.current?.fitToCoordinates(path, {
        edgePadding: { top: 80, right: 42, bottom: 65, left: 32 + inset },
        animated: true,
      });
    }
  }, [focus, ready, inset, target?.latitude, target?.longitude]);
  const done = path.filter((p) => trip.km !== null && p.km <= trip.km);
  return (
    <MapView
      ref={map}
      style={{ flex: 1 }}
      initialRegion={{
        latitude: 6.916,
        longitude: 79.917,
        latitudeDelta: 0.18,
        longitudeDelta: 0.18,
      }}
      showsPointsOfInterest={false}
      toolbarEnabled={false}
      onMapReady={() => setReady(true)}
      onPanDrag={() => changeFocus('manual')}
    >
      <Polyline coordinates={path} strokeWidth={5} strokeColor={blue} />
      {done.length > 1 && <Polyline coordinates={done} strokeWidth={5} strokeColor="#99afe0" />}
      {stops.map((s, i) => (
        <Marker
          key={s.name}
          title={s.name}
          coordinate={s}
          anchor={{ x: 0.5, y: 0.5 }}
          onPress={() => changeFocus(i)}
        >
          <View
            style={{
              width: 17,
              height: 17,
              borderRadius: 9,
              borderWidth: 3,
              borderColor: blue,
              backgroundColor: i === focus ? blue : 'white',
            }}
          />
        </Marker>
      ))}
      {point && (
        <Marker
          coordinate={point}
          zIndex={10}
          title={busId}
          anchor={{ x: 0.5, y: 0.5 }}
          onPress={() => changeFocus('bus')}
        >
          <View
            style={{
              backgroundColor: '#122342',
              padding: 7,
              borderRadius: 24,
              borderWidth: 3,
              borderColor: 'white',
            }}
          >
            <Icon name="bus" color="#ffca40" size={24} />
          </View>
        </Marker>
      )}
    </MapView>
  );
}
