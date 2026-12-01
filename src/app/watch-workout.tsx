import { useEffect, useState } from "react";
import { AppState, Platform, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import {
  Button,
  Card,
  Header,
  Screen,
  Section,
} from "../components/Primitives";
import { useTheme } from "../providers/ThemeProvider";
import {
  watch,
  workoutTime,
  type LiveWorkout,
  type SavedWorkout,
} from "../services/heartRateWearable/live";

const descriptions = {
  idle: "Start a climbing workout to see readings from your paired watch.",
  starting:
    "Opening ClimbNova on your watch. On first use, review the Health permissions on both devices.",
  tracking: "Workout in progress",
  finishing: "Finishing workout on your watch…",
  ended:
    "Workout ended. Your saved workout will appear below when Apple Health syncs.",
  disconnected:
    "Watch disconnected. Open ClimbNova on the watch to check or end the workout. Tracking will resume here when it reconnects.",
  error: "Could not start or continue the workout.",
  unsupported:
    "Live tracking requires the native ClimbNova iPhone and Apple Watch apps.",
};

export default function WatchWorkoutScreen() {
  const { ui, colors } = useTheme();
  const [state, setState] = useState<LiveWorkout>({ phase: "idle" });
  const [clock, setClock] = useState(0);
  const [history, setHistory] = useState<SavedWorkout[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(
    AppState.currentState !== "background",
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (value) =>
      setForeground(value === "active"),
    );
    return () => sub.remove();
  }, []);

  // The native session owns the workout, including while this screen is unmounted.
  useEffect(() => {
    if (!watch || !focused || !foreground) return;
    const bridge = watch;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      try {
        const next = await bridge.snapshot();
        if (!disposed) {
          setState(next);
          setClock(Date.now() / 1000);
        }
      } catch (e) {
        if (!disposed) setError((e as Error).message);
      } finally {
        if (!disposed) timer = setTimeout(tick, 1000);
      }
    }
    void tick();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [focused, foreground]);

  const [refreshCount, setRefreshCount] = useState(0);
  useEffect(() => {
    if (!watch || !focused || !foreground) return;
    const bridge = watch;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const read = () => {
      bridge
        .history()
        .then((rows) => {
          if (disposed) return;
          setHistory(rows);
          if (
            state.phase === "ended" &&
            !rows.some((row) => row.startedAt === state.startedAt)
          ) {
            timer = setTimeout(read, 15000);
          }
        })
        .catch((e: Error) => {
          if (!disposed && refreshCount > 0) setError(e.message);
        });
    };
    read();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [refreshCount, focused, foreground, state.phase, state.startedAt]);

  async function act(end: boolean) {
    if (!watch || busy) return;
    setBusy(true);
    setError("");
    try {
      if (end) await watch.stop();
      else await watch.start();
      setState(await watch.snapshot());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const running = state.phase === "tracking";
  const age =
    state.measuredAt === undefined
      ? undefined
      : Math.max(0, Math.floor(clock - state.measuredAt));
  const fresh = running && age !== undefined && age <= 20;
  return (
    <Screen>
      <Header title="Apple Watch workout" back />
      {!watch ? (
        <Card>
          <Text style={ui.heading}>Paired iPhone and Apple Watch required</Text>
          <Text style={ui.body}>
            {Platform.OS === "ios"
              ? "Open the native ClimbNova build on an iPhone with iOS 17 or later and install its watch companion (watchOS 10 or later). Expo Go supports the video demo."
              : "Start and track a live climbing workout in ClimbNova on your iPhone."}
          </Text>
        </Card>
      ) : (
        <>
          <Card>
            <Text style={ui.heading}>
              {state.message || descriptions[state.phase]}
            </Text>
            {running && (
              <View>
                <Text style={ui.label}>APPLE WATCH HEART RATE</Text>
                <Text style={[ui.title, { fontSize: 44, color: colors.text }]}>
                  {fresh && state.bpm != null ? Math.round(state.bpm) : "—"} BPM
                </Text>
                <Text style={ui.small}>
                  {age === undefined
                    ? "Waiting for a reading. Check the watch fit and ClimbNova’s heart-rate permission if this persists."
                    : fresh
                      ? `Updated ${age}s ago`
                      : `Last reading ${Math.round(state.bpm ?? 0)} BPM · ${age}s ago`}
                </Text>
              </View>
            )}
            {state.startedAt != null && (
              <Text style={ui.body}>
                Elapsed{" "}
                {workoutTime((state.endedAt ?? clock) - state.startedAt)}
              </Text>
            )}
            {state.meanBpm != null && state.maxBpm != null && (
              <Text style={ui.body}>
                Average {Math.round(state.meanBpm)} BPM · Peak{" "}
                {Math.round(state.maxBpm)} BPM
              </Text>
            )}
            {running ? (
              <Button
                label="End workout"
                onPress={() => void act(true)}
                disabled={busy}
              />
            ) : (
              ["idle", "ended", "error", "disconnected"].includes(
                state.phase,
              ) && (
                <Button
                  label={
                    state.phase === "disconnected"
                      ? "Resume or start workout"
                      : "Start workout"
                  }
                  onPress={() => void act(false)}
                  disabled={busy}
                />
              )
            )}
            {error !== "" && (
              <Text accessibilityRole="alert" style={ui.body}>
                {error}
              </Text>
            )}
          </Card>
          <Section
            title="Recent watch workouts"
            action={
              <Button
                label="Refresh"
                variant="ghost"
                compact
                onPress={() => setRefreshCount((n) => n + 1)}
              />
            }
          />
          {history.length === 0 && (
            <Text style={ui.small}>
              ClimbNova workouts shared through Apple Health appear here.
            </Text>
          )}
          {history.map((item) => (
            <Card key={item.id}>
              <Text style={ui.heading}>
                {new Date(item.startedAt * 1000).toLocaleString()}
              </Text>
              <Text style={ui.body}>
                Climbing · {workoutTime(item.durationSec)}
                {item.meanBpm != null
                  ? ` · Avg ${Math.round(item.meanBpm)} BPM`
                  : ""}
                {item.maxBpm != null
                  ? ` · Peak ${Math.round(item.maxBpm)} BPM`
                  : ""}
              </Text>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
