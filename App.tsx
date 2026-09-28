import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>ClimbNova</Text>
      <Text style={styles.subtitle}>Climbing session analysis</Text>
      <Text style={styles.caption}>App skeleton ready for development</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f4f7f6',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: { fontSize: 32, fontWeight: '700', color: '#163b36' },
  subtitle: { marginTop: 8, fontSize: 17, color: '#355d57' },
  caption: { marginTop: 24, fontSize: 14, color: '#647d77' },
});
