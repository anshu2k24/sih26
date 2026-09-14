import React from "react";
import { HeroCarousel } from "../components/dashboard/HeroCarousel";
import { StatsStrip } from "../components/dashboard/StatsStrip";
import { PlatformOverview } from "../components/dashboard/PlatformOverview";
import { Capabilities } from "../components/dashboard/Capabilities";
import { LiveSnapshot } from "../components/dashboard/LiveSnapshot";
import { QuickAccess } from "../components/dashboard/QuickAccess";

export const DashboardPage: React.FC = () => {
  return (
    <div>
      {/* 1 — Cinematic hero (product message over the oil-well photograph) */}
      <HeroCarousel />

      {/* 2 — Headline metrics band (navy, adds depth under the hero) */}
      <StatsStrip />

      {/* 3 — "What we do" overview (editable copy) */}
      <PlatformOverview />

      {/* 4 — Platform capabilities */}
      <Capabilities />

      {/* 5 — Live operations snapshot (shows it's a real-time product) */}
      <LiveSnapshot />

      {/* 6 — Section launcher */}
      <div className="max-w-[1400px] mx-auto px-6 pb-16">
        <QuickAccess />
      </div>
    </div>
  );
};
