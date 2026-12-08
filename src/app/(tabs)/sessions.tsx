import { useCallback, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { listClimbs } from "../../services/localStorage/movementHistory";
import { useTheme } from "../../providers/ThemeProvider";
import { router, useFocusEffect } from "expo-router";
import { useApp } from "../../providers/AppProvider";
import { SessionCard } from "../../components/SessionCard";
import {
  Screen,
  Header,
  Card,
  Button,
  EmptyState,
  Field,
  SegmentedControl,
  ToggleRow,
} from "../../components/Primitives";

export default function Sessions() {
  const { state, toggleFavorite } = useApp();
  const { ui } = useTheme();
  const [climbs, setClimbs] = useState<Awaited<ReturnType<typeof listClimbs>>>(
    [],
  );
  const [section, setSection] = useState<"Saved climbs" | "Demo sessions">(
    "Saved climbs",
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError("");
      listClimbs()
        .then((items) => {
          if (active) setClimbs(items);
        })
        .catch(() => {
          if (active) setError("Saved climbs could not be opened.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, []),
  );
  const [search, setSearch] = useState("");
  const [type, setType] = useState<"Bouldering" | "Earlier sessions">(
    "Bouldering",
  );
  const [grade, setGrade] = useState("");
  const [favorites, setFavorites] = useState(false);
  const filtered = useMemo(
    () =>
      state.sessions.filter(
        (s) =>
          (type === "Bouldering"
            ? s.climbType === "Bouldering"
            : s.climbType !== "Bouldering") &&
          s.routeName.toLowerCase().includes(search.toLowerCase()) &&
          s.grade.toLowerCase().includes(grade.toLowerCase()) &&
          (!favorites || s.favorite),
      ),
    [state.sessions, type, search, grade, favorites],
  );
  const visible = climbs.filter((c) =>
    [c.name, c.grade, c.video.name]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <Screen>
      <Header title="Your sessions" />
      <SegmentedControl
        options={["Saved climbs", "Demo sessions"] as const}
        value={section}
        onChange={setSection}
      />
      {section === "Saved climbs" ? (
        <>
          <Field
            label="Search saved climbs"
            value={search}
            onChange={setSearch}
            placeholder="Climb name, grade, or video"
          />
          {error ? (
            <Text accessibilityRole="alert" style={ui.body}>
              {error}
            </Text>
          ) : null}
          {loading ? (
            <Text style={ui.small}>Loading saved climbs…</Text>
          ) : climbs.length === 0 && !error ? (
            <Text style={ui.body}>
              Complete a video analysis to save your first climb here.
            </Text>
          ) : null}
          {!loading && !error && climbs.length > 0 && !visible.length && (
            <Text style={ui.body}>No saved climbs match this search.</Text>
          )}
          {visible.map((c) => (
            <Card key={c.id}>
              <Text style={ui.heading}>{c.name}</Text>
              <Text style={ui.small}>
                {[c.grade, new Date(c.date).toLocaleDateString(), c.video.name]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              <Button
                label="Open movement analysis"
                onPress={() =>
                  router.push({
                    pathname: "/movement/[id]",
                    params: { id: c.id },
                  })
                }
              />
            </Card>
          ))}
        </>
      ) : (
        <>
          <Field
            label="Search sessions"
            value={search}
            onChange={setSearch}
            placeholder="Search route or problem…"
          />
          <SegmentedControl
            options={
              state.sessions.some((s) => s.climbType !== "Bouldering")
                ? (["Bouldering", "Earlier sessions"] as const)
                : (["Bouldering"] as const)
            }
            value={type}
            onChange={setType}
          />
          <View style={{ gap: 15 }}>
            <Field
              label="Filter by grade"
              value={grade}
              onChange={setGrade}
              placeholder="All grades · enter V4"
              maxLength={12}
            />
            <ToggleRow
              title="Favorites only"
              value={favorites}
              onChange={setFavorites}
            />
          </View>
          {filtered.length ? (
            filtered.map((s) => (
              <SessionCard
                key={s.id}
                session={s}
                onFavorite={() => toggleFavorite(s.id)}
              />
            ))
          ) : (
            <EmptyState
              title={
                state.sessions.length ? "No matching climbs" : "A fresh start"
              }
              body={
                state.sessions.length
                  ? "Try another route, grade, or filter."
                  : "Your sessions will appear here after a demo analysis."
              }
              action={
                <Button
                  label={
                    state.sessions.length ? "Clear filters" : "Analyze a climb"
                  }
                  onPress={() => {
                    if (state.sessions.length) {
                      setSearch("");
                      setType("Bouldering");
                      setGrade("");
                      setFavorites(false);
                    } else router.push("/(tabs)/analyze");
                  }}
                />
              }
            />
          )}
        </>
      )}
    </Screen>
  );
}
