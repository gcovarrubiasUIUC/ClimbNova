import { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../../providers/AppProvider";
import { SessionCard } from "../../components/SessionCard";
import {
  Screen,
  Header,
  Button,
  EmptyState,
  Field,
  SegmentedControl,
  ToggleRow,
} from "../../components/Primitives";

export default function Sessions() {
  const { state, toggleFavorite } = useApp();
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
  return (
    <Screen>
      <Header
        title="Your sessions"
        subtitle={`${state.sessions.length} climbs. Every attempt counts.`}
      />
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
          title={state.sessions.length ? "No matching climbs" : "A fresh start"}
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
    </Screen>
  );
}
