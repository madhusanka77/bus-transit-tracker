import React from 'react';
import { Pressable, Text } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

export const blue = '#2957ba';
export const ink = '#122342';
export const muted = '#61708a';
export const line = '#dee5ef';
export const row = { flexDirection: 'row', alignItems: 'center' };
export const floating = {
  backgroundColor: 'white',
  borderRadius: 13,
  boxShadow: '0 3px 16px rgba(23,46,88,0.14), 0 1px 3px rgba(23,46,88,0.08)',
};
export function Label({ size = 14, color = ink, weight = 600, style, ...props }) {
  return <Text {...props} style={[{ fontFamily: 'm' + weight, fontSize: size, color }, style]} />;
}
export function Icon({ name, size = 20, color = ink }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} />;
}
export function Button({ style, label, children, ...props }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...props}
      style={({ pressed, hovered }) => [
        row,
        { justifyContent: 'center', gap: 7 },
        style,
        hovered && { opacity: 0.82 },
        (pressed || props.disabled) && { opacity: 0.53 },
      ]}
    >
      {children}
    </Pressable>
  );
}
