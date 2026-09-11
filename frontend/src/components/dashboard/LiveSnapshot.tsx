import React from "react";
import { CurrentWell } from "./CurrentWell";
import { OperationalHealth } from "./OperationalHealth";
import { RecentAlerts } from "./RecentAlerts";
import { SectionHeader, StatusPill } from "../ui/primitives";

export const LiveSnapshot: React.FC = () => (
  <div className="max-w-[1400px] mx-auto px-6 py-14">
    <SectionHeader
      eyebrow="Live Operations"
      title="Current operation at a glance"
      description="A real-time snapshot of the active well · demonstration data"
      action={<StatusPill level="NORMAL" label="LIVE" pulse />}
    />
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-5"><CurrentWell /></div>
      <div className="lg:col-span-4"><OperationalHealth /></div>
      <div className="lg:col-span-3"><RecentAlerts /></div>
    </div>
  </div>
);
