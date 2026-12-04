import { useState } from "react";
import { Text } from "react-native";
import { useTheme } from "../providers/ThemeProvider";
import {
  climbSightLimbLabel,
  type ClimbSightReport,
} from "../services/videoAnalysis/climbSight";
import { MovementTimeline } from "./MovementTimeline";
import { Button, Section } from "./Primitives";

export function ClimbSightFeedback({
  report,
  handContacts,
  cursor,
  onSeek,
}: {
  report: ClimbSightReport;
  handContacts?: number;
  cursor: number;
  onSeek: (time: number) => void;
}) {
  const { ui } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const hands = report.moves.filter((move) =>
    move.limb.endsWith("hand"),
  ).length;
  const visible = expanded ? report.moves : report.moves.slice(0, 10);
  return (
    <>
      <Section title="Movement report" />
      <Text style={ui.body}>
        {hands} hand moves · {report.moves.length - hands} foot moves
      </Text>
      <Text style={ui.small}>
        Tracking quality {report.quality} · pose detected in{" "}
        {Math.round(report.poseCoverage * 100)}% of sampled frames
      </Text>
      {handContacts !== undefined && (
        <Text style={ui.body}>
          Wall tracking found {handContacts} hand contact intervals. Movement
          analysis estimates moves between resting positions.
        </Text>
      )}
      {report.warnings.map((warning, index) => (
        <Text key={index} style={ui.small}>
          {warning}
        </Text>
      ))}
      {visible.length ? (
        <MovementTimeline
          movements={visible.map((move) => ({
            kind: "limb-move",
            id: `${move.limb}-${move.startSec}`,
            tSec: move.startSec,
            endSec: move.endSec,
            label: climbSightLimbLabel(move.limb),
          }))}
          marker={cursor}
          onSelect={onSeek}
        />
      ) : (
        <Text style={ui.small}>
          No reliable limb moves were found in this clip.
        </Text>
      )}
      {report.moves.length > 10 && (
        <Button
          variant="ghost"
          compact
          label={expanded ? "Show fewer moves" : "Show all moves"}
          onPress={() => setExpanded(!expanded)}
        />
      )}
    </>
  );
}
