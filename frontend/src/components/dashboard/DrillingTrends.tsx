import React from "react";
import {
  ResponsiveContainer, AreaChart, Area, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
} from "recharts";
import { depthSeries, pressureSeries, rpmTorqueSeries } from "../../mock/telemetry";
import { Card, SectionHeader } from "../ui/primitives";
import { NavLink } from "react-router-dom";

const axis = { fontSize: 11, fill: "#8a97a8" };
const gridStroke = "#eef1f5";

const tooltipStyle = {
  contentStyle: {
    background: "#ffffff",
    border: "1px solid #e3e8ef",
    borderRadius: 6,
    fontSize: 12,
    boxShadow: "0 8px 24px rgba(16,32,58,0.12)",
  },
  labelStyle: { color: "#16202e", fontWeight: 600 },
};

const ChartCard: React.FC<{ title: string; unit: string; children: React.ReactNode }> = ({ title, unit, children }) => (
  <Card interactive className="p-4">
    <div className="flex items-center justify-between mb-3">
      <span className="text-[13px] font-semibold text-[var(--text)]">{title}</span>
      <span className="text-[11px] text-[var(--text-faint)]">{unit}</span>
    </div>
    <div style={{ height: 150 }}>
      <ResponsiveContainer width="100%" height="100%">{children as any}</ResponsiveContainer>
    </div>
  </Card>
);

export const DrillingTrends: React.FC = () => (
  <div>
    <SectionHeader
      eyebrow="Drilling Trends"
      title="Recent Operational Trends"
      description="Last ~90 minutes · demonstration data"
      action={<NavLink to="/analytics" className="text-[13px] font-semibold text-[var(--blue)] hover:underline">Open Analytics →</NavLink>}
    />
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <ChartCard title="Depth over time" unit="m (MD)">
        <AreaChart data={depthSeries} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="gDepth" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1d4ed8" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={gridStroke} vertical={false} />
          <XAxis dataKey="t" tick={axis} tickLine={false} axisLine={{ stroke: gridStroke }} minTickGap={20} />
          <YAxis tick={axis} tickLine={false} axisLine={false} domain={["dataMin - 3", "dataMax + 3"]} width={44} />
          <Tooltip {...tooltipStyle} />
          <Area type="monotone" dataKey="depth" stroke="#1d4ed8" strokeWidth={2} fill="url(#gDepth)" dot={false} />
        </AreaChart>
      </ChartCard>

      <ChartCard title="Standpipe pressure" unit="bar">
        <LineChart data={pressureSeries} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke={gridStroke} vertical={false} />
          <XAxis dataKey="t" tick={axis} tickLine={false} axisLine={{ stroke: gridStroke }} minTickGap={20} />
          <YAxis tick={axis} tickLine={false} axisLine={false} domain={["dataMin - 4", "dataMax + 4"]} width={44} />
          <Tooltip {...tooltipStyle} />
          <Line type="monotone" dataKey="spp" stroke="#ea580c" strokeWidth={2} dot={false} />
        </LineChart>
      </ChartCard>

      <ChartCard title="RPM vs Torque" unit="rpm · kN·m">
        <LineChart data={rpmTorqueSeries} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke={gridStroke} vertical={false} />
          <XAxis dataKey="t" tick={axis} tickLine={false} axisLine={{ stroke: gridStroke }} minTickGap={20} />
          <YAxis yAxisId="l" tick={axis} tickLine={false} axisLine={false} width={34} />
          <YAxis yAxisId="r" orientation="right" tick={axis} tickLine={false} axisLine={false} width={30} />
          <Tooltip {...tooltipStyle} />
          <Line yAxisId="l" type="monotone" dataKey="rpm" stroke="#0f2a4a" strokeWidth={2} dot={false} />
          <Line yAxisId="r" type="monotone" dataKey="torque" stroke="#1d4ed8" strokeWidth={2} strokeDasharray="4 3" dot={false} />
        </LineChart>
      </ChartCard>
    </div>
  </div>
);
