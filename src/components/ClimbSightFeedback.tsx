import { useState } from "react";
import { Text } from "react-native";
import { useTheme } from "../providers/ThemeProvider";
import {
  climbSightLimbLabel,
  type ClimbSightReport,
} from "../services/videoAnalysis/climbSight";
import { MovementTimeline } from "./MovementTimeline";
import { MovementAnalysisDetails } from "./MovementAnalysisDetails";
import { Button, Section } from "./Primitives";

export function ClimbSightFeedback({
  report,
  handContacts,
  weightKg,
  cursor,
  onSeek,
}: {
  report: ClimbSightReport;
  handContacts?: number;
  weightKg?: number;
  cursor: number;
  onSeek: (time: number) => void;
}) {
  const { ui } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const hands = report.moves.filter((move) =>
    move.limb.endsWith("hand"),
  ).length;
  const visible = expanded ? report.moves : report.moves.slice(0, 10);
  const efficiency = report.pathEfficiency ?? report.efficiencySection?.ratio;
  const height = report.details?.heightM;
  return (
    <>
      <Section title="Movement report" />
      <Text style={ui.body}>
        {hands} hand moves · {report.moves.length - hands} foot moves
      </Text>
      <Text style={ui.small}>
        Tracking quality {report.quality} · pose detected in{" "}
        {Math.round(report.poseCoverage * 100)}% of sampled frames
        {report.frames && report.sampleFps
          ? ` (${report.frames} frames at ${report.sampleFps.toFixed(1)} fps)`
          : ""}
      </Text>
      <Text style={ui.heading}>
        {report.efficiencySection
          ? "Tracked section efficiency"
          : "Path efficiency"}{" "}
        ·{" "}
        {efficiency == null
          ? "Unavailable"
          : `${Math.round(efficiency * 100)}%`}
      </Text>
      <Text style={ui.small}>
        {efficiency == null
          ? "This clip needs a more continuous body track or more visible movement. Keep the camera steady and your whole body in view."
          : report.efficiencySection
            ? `Measured from ${report.efficiencySection.startSec.toFixed(1)} to ${report.efficiencySection.endSec.toFixed(1)} seconds.`
            : "Straight-line distance from the start to your highest tracked point divided by the total distance your body travelled in the image. Sideways moves and downclimbing can lower it."}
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
      <MovementAnalysisDetails
        details={report.details}
        duration={report.durationSec}
        weightKg={weightKg}
        cursor={cursor}
        onSeek={onSeek}
      />
      <Section title="Movement timeline" />
      {visible.length ? (
        <MovementTimeline
          movements={visible.map((move) => ({
            kind: "limb-move",
            id: `${move.limb}-${move.startSec}`,
            tSec: move.startSec,
            endSec: move.endSec,
            label: climbSightLimbLabel(move.limb),
            detail:
              move.meanSpeed === undefined
                ? undefined
                : `${(move.meanSpeed * (height ?? 1)).toFixed(2)} ${height ? "m/s" : "body heights/s"} avg`,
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
