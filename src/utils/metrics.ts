import { Session, SignalQuality, VitalsSample } from "../types";
export const clock = (n: number) =>
  `${Math.floor(Math.max(0, n) / 60)}:${String(Math.floor(Math.max(0, n) % 60)).padStart(2, "0")}`;
export const monthKey = () => new Date().toISOString().slice(0, 7);
export const average = (values: number[]) =>
  values.length
    ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
    : 0;
export function quality(samples: VitalsSample[]): SignalQuality {
  return samples.some((s) => s.signalQuality === "Poor")
    ? "Poor"
    : samples.some((s) => s.signalQuality === "Fair")
      ? "Fair"
      : "Good";
}
export function metrics(session: Session) {
  const hr = session.vitals.map((v) => v.heartRateBpm);
  const rr = session.vitals.map((v) => v.respiratoryRateBrpm);
  return {
    avgHr: average(hr),
    peakHr: hr.length ? Math.max(...hr) : 0,
    avgRr: average(rr),
    peakRr: rr.length ? Math.max(...rr) : 0,
    quality: quality(session.vitals),
  };
}
export function weeklySessions(sessions: Session[], days = 7) {
  const cutoff = Date.now() - days * 86400000;
  return sessions.filter((s) => new Date(s.date).getTime() >= cutoff);
}
export function streak(sessions: Session[]) {
  const days = new Set(sessions.map((s) => new Date(s.date).toDateString()));
  let count = 0;
  const date = new Date();
  if (!days.has(date.toDateString())) date.setDate(date.getDate() - 1);
  while (days.has(date.toDateString())) {
    count++;
    date.setDate(date.getDate() - 1);
  }
  return count;
}
