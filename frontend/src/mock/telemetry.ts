/**
 * Mock live telemetry: current channel values + short time-series for trends.
 * Replace with WebSocket stream / GET /api/wells/:id/telemetry later.
 */
export type ChannelState = "normal" | "warning" | "critical";

export interface TelemetryChannel {
  key: string;
  label: string;
  value: number;
  unit: string;
  state: ChannelState;
  /** small delta vs previous sample, for a subtle trend hint */
  delta: number;
}

export const telemetryChannels: TelemetryChannel[] = [
  { key: "rpm", label: "Rotary Speed", value: 118, unit: "rpm", state: "normal", delta: +2 },
  { key: "wob", label: "Weight on Bit", value: 12.6, unit: "klbf", state: "normal", delta: -0.3 },
  { key: "torque", label: "Torque", value: 9.7, unit: "kN·m", state: "normal", delta: +0.4 },
  { key: "spp", label: "Standpipe Pressure", value: 214, unit: "bar", state: "warning", delta: +11 },
  { key: "temp", label: "Bottomhole Temp", value: 92, unit: "°C", state: "normal", delta: +1 },
  { key: "flow", label: "Flow Rate (in)", value: 2250, unit: "L/min", state: "normal", delta: +5 },
];

/** depth (m) over the last ~2h, sampled every ~10 min */
export interface DepthPoint { t: string; depth: number; }
export const depthSeries: DepthPoint[] = [
  { t: "13:40", depth: 1492.0 },
  { t: "13:50", depth: 1494.6 },
  { t: "14:00", depth: 1497.1 },
  { t: "14:10", depth: 1499.0 },
  { t: "14:20", depth: 1501.3 },
  { t: "14:30", depth: 1503.5 },
  { t: "14:40", depth: 1505.2 },
  { t: "14:50", depth: 1507.0 },
  { t: "15:00", depth: 1508.1 },
  { t: "15:10", depth: 1509.1 },
];

/** pressure (bar) trend */
export interface PressurePoint { t: string; spp: number; }
export const pressureSeries: PressurePoint[] = [
  { t: "13:40", spp: 201 },
  { t: "13:50", spp: 203 },
  { t: "14:00", spp: 205 },
  { t: "14:10", spp: 204 },
  { t: "14:20", spp: 207 },
  { t: "14:30", spp: 209 },
  { t: "14:40", spp: 208 },
  { t: "14:50", spp: 211 },
  { t: "15:00", spp: 213 },
  { t: "15:10", spp: 214 },
];

/** RPM vs torque trend */
export interface RpmTorquePoint { t: string; rpm: number; torque: number; }
export const rpmTorqueSeries: RpmTorquePoint[] = [
  { t: "13:40", rpm: 112, torque: 9.1 },
  { t: "13:50", rpm: 114, torque: 9.2 },
  { t: "14:00", rpm: 115, torque: 9.0 },
  { t: "14:10", rpm: 116, torque: 9.4 },
  { t: "14:20", rpm: 117, torque: 9.3 },
  { t: "14:30", rpm: 119, torque: 9.6 },
  { t: "14:40", rpm: 118, torque: 9.5 },
  { t: "14:50", rpm: 120, torque: 9.7 },
  { t: "15:00", rpm: 119, torque: 9.6 },
  { t: "15:10", rpm: 118, torque: 9.7 },
];
