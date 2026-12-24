import React from 'react';
import Svg, { G, Rect, Circle, Ellipse, Path, Defs, LinearGradient, Stop, Text } from 'react-native-svg';

// A small, scalable cityscape for the route summary.
export default function BusArt({ width, number }) {
  return (
    <Svg width={width} height={width * 0.68} viewBox="0 0 200 136">
      <Defs>
        <LinearGradient id="paint" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#fffdf3" />
          <Stop offset="1" stopColor="#ffac1c" />
        </LinearGradient>
        <LinearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#112e44" />
          <Stop offset="1" stopColor="#386d82" />
        </LinearGradient>
      </Defs>
      <Circle cx="134" cy="59" r="48" fill="#ffedac" />
      <Path
        fill="#fff"
        d="M42 37a9 9 0 0 1 10-7 12 12 0 0 1 23 2 7 7 0 0 1 8 5ZM141 25a6 6 0 0 1 7-5 8 8 0 0 1 15 1 6 6 0 0 1 7 4Z"
      />
      <Path
        fill="#efb442"
        d="M4 111V79h9V62h13v20h5V50h13v15h16V45h8v-6h5v6h7v30h46V51h14V31h13v24h6V44h14v33h9V60h14v51Z"
      />
      <Path d="M114 2l1 21 4 4-3 6 2 22h-8l2-22-3-6 4-4Z" fill="#db8823" />
      <Path d="M104 21l5 3 5-6 5 6 5-3-4 10h-12Z" fill="#de841c" />
      <Path d="M108 28h12M35 55v16m5-16v16m106-34v17m21-6v18" stroke="#eaf3ff" strokeWidth="2" />
      {[15, 28, 175, 187].map((x, i) => (
        <G key={x}>
          <Ellipse
            cx={x}
            cy={i % 2 ? 80 : 88}
            rx="8"
            ry={i % 2 ? 21 : 14}
            fill={i % 2 ? '#fac355' : '#dc8f29'}
          />
          <Path d={`M${x} 82v29`} stroke="#cc8021" strokeWidth="2" />
        </G>
      ))}
      <Ellipse cx="105" cy="115" rx="89" ry="6" fill="#d89c2f" />
      <Path d="M39 107l6-50q1-10 11-11l48-7 55 12q7 2 8 11l2 42-60 12z" fill="#9b5511" />
      {[55, 117, 153].map((x) => (
        <G key={x}>
          <Ellipse cx={x} cy={x === 153 ? 103 : 110} rx="9" ry="12" fill="#12254c" />
          <Ellipse cx={x + 2} cy={x === 153 ? 103 : 110} rx="4" ry="7" fill="#afbfdf" />
        </G>
      ))}
      <Path d="M102 40l57 12q6 1 6 10l3 39-8 2q-4-18-13 2l-22 5q-6-24-16 2l-8 1Z" fill="#f6a11c" />
      <Path d="M103 46l57 10q3 1 3 6l1 18-59 5Z" fill="#17294d" />
      <Path
        d="M109 47l2 37m11-34l1 33m10-31 1 30m10-28 1 27m8-25 1 24"
        stroke="#7298dd"
        strokeWidth="2"
      />
      <Path d="M126 89l40-5v5l-40 8Z" fill="#fff2be" />
      <Path
        d="M38 103l3-42q1-13 13-15l39-6q13-2 14 12l2 56q0 7-7 7l-57-4q-7 0-7-8Z"
        fill="url(#paint)"
      />
      <Path d="M44 84l3-25q0-7 6-8l40-6q8 0 8 7l1 31q0 6-6 6l-47-1q-6 0-5-4Z" fill="url(#glass)" />
      <Path d="M46 65l55-5-1-10q0-6-10-4l-36 5q-7 1-7 7Z" fill="#112449" />
      <Text
        x="73"
        y="59"
        fontSize="10"
        textAnchor="middle"
        fontWeight="bold"
        fill="#ffda81"
        transform="rotate(-6 73 59)"
      >
        {number}
      </Text>
      <Path d="M54 85l20-21 11-1-21 22Zm16 0 21-22h4L74 85Z" fill="#96c8ff" opacity=".27" />
      <Path d="M36 68h6v12h-6q-3 0-3-3v-6q0-3 3-3Zm69-3h7q3 0 3 3v8q0 3-3 3h-5Z" fill="#132755" />
      <Path d="M44 94l13 2 3 5-15-1Zm55 1-13 2-3 5 16-1Z" fill="white" />
      <Path d="M40 104l66 3v4l-66-3Z" fill="#8b4716" />
      <Rect x="64" y="104" width="15" height="5" rx="1" fill="#ffc857" />
    </Svg>
  );
}
