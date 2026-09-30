import { router } from "expo-router";
import { Screen, Header, EmptyState, Button } from "../components/Primitives";
export default function NotFound() {
  return (
    <Screen>
      <Header title="Off route" />
      <EmptyState
        title="That screen is not here"
        body="Return home to find your next climb."
        action={
          <Button label="Go home" onPress={() => router.replace("/(tabs)")} />
        }
      />
    </Screen>
  );
}
