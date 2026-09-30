import Svg, { Circle, Path, Polyline } from "react-native-svg";
export function WallArt({ height = 180 }: { height?: number }) {
  return (
    <Svg width="100%" height={height} viewBox="0 0 340 180">
      <Path d="M0 180 L54 86 118 134 206 15 340 180" fill="#192B43" />
      <Path d="M116 180 L206 15 245 107 340 180" fill="#213957" />
      <Path
        d="M206 15 L189 92 222 76 245 107"
        fill="none"
        stroke="#395778"
        strokeWidth="1"
      />
      {[
        [64, 134],
        [110, 152],
        [166, 111],
        [211, 72],
        [237, 39],
        [285, 112],
        [193, 150],
        [289, 153],
      ].map(([x, y], i) => (
        <Circle
          key={i}
          cx={x}
          cy={y}
          r={i % 2 ? 4 : 6}
          fill={i < 5 ? "#398BFF" : "#526178"}
        />
      ))}
      <Polyline
        points="110,152 166,111 211,72 237,39"
        fill="none"
        stroke="#398BFF"
        strokeDasharray="4 7"
        opacity=".55"
      />
      <Circle cx="195" cy="89" r="7" fill="#DFE9F8" />
      <Path
        d="M192 98 L181 124 M192 101 L212 73 M190 104 L168 111 M181 124 L162 144 M181 124 L197 149"
        fill="none"
        stroke="#DFE9F8"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
