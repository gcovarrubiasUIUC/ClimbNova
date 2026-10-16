import { useTheme } from "../providers/ThemeProvider";
import Svg, { Circle, Path, Polyline } from "react-native-svg";
export function WallArt({ height = 180 }: { height?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width="100%" height={height} viewBox="0 0 340 180">
      <Path d="M0 180 L54 86 118 134 206 15 340 180" fill={colors.artFace} />
      <Path d="M116 180 L206 15 245 107 340 180" fill={colors.artWall} />
      <Path
        d="M206 15 L189 92 222 76 245 107"
        fill="none"
        stroke={colors.artLine}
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
          fill={i < 5 ? colors.blue : colors.muted}
        />
      ))}
      <Polyline
        points="110,152 166,111 211,72 237,39"
        fill="none"
        stroke={colors.blue}
        strokeDasharray="4 7"
        opacity=".55"
      />
      <Circle cx="195" cy="89" r="7" fill={colors.artPerson} />
      <Path
        d="M192 98 L181 124 M192 101 L212 73 M190 104 L168 111 M181 124 L162 144 M181 124 L197 149"
        fill="none"
        stroke={colors.artPerson}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
