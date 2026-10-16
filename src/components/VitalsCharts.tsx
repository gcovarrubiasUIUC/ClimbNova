import { Text, View } from "react-native";
import { VitalsSample } from "../types";
import { Card, Icon } from "./Primitives";
import { LineChart } from "./LineChart";
import { SignalQualityBadge } from "./SignalQualityBadge";
import { useTheme } from "../providers/ThemeProvider";
import { average, quality } from "../utils/metrics";
interface Props {
  samples: VitalsSample[];
  duration: number;
  marker?: number;
  onSelect?: (t: number) => void;
}
function VitalsChart({
  samples,
  duration,
  marker,
  onSelect,
  respiratory = false,
}: Props & { respiratory?: boolean }) {
  const { colors, ui } = useTheme();
  const values = samples.map((s) =>
    respiratory ? s.respiratoryRateBrpm : s.heartRateBpm,
  );
  return (
    <Card>
      <View style={ui.between}>
        <View style={ui.row}>
          <Icon
            name={respiratory ? "pulse-outline" : "heart-outline"}
            color={respiratory ? colors.purple : colors.blue}
          />
          <Text style={[ui.heading, { fontSize: 16 }]}>
            {respiratory
              ? "Estimated respiratory rate"
              : "Estimated heart rate"}
          </Text>
        </View>
      </View>
      <View style={ui.between}>
        <Text style={{ color: colors.text, fontSize: 24, fontWeight: "700" }}>
          {average(values)}{" "}
          <Text style={ui.small}>
            {respiratory ? "breaths/min" : "bpm"} · avg
          </Text>
        </Text>
        <SignalQualityBadge quality={quality(samples)} />
      </View>
      <LineChart
        data={samples.map((s, i) => ({ tSec: s.tSec, value: values[i] }))}
        duration={duration}
        marker={marker}
        onSelect={onSelect}
        color={respiratory ? colors.purple : colors.blue}
      />
      <Text style={ui.small}>Video time · synthetic demo estimates</Text>
    </Card>
  );
}
export const HeartRateChart = (props: Props) => <VitalsChart {...props} />;
export const RespiratoryRateChart = (props: Props) => (
  <VitalsChart {...props} respiratory />
);
