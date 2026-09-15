import React from "react";
import { HeroCarousel } from "../components/dashboard/HeroCarousel";
import { StatsStrip } from "../components/dashboard/StatsStrip";
import { PlatformOverview } from "../components/dashboard/PlatformOverview";
import { Capabilities } from "../components/dashboard/Capabilities";
import { QuickAccess } from "../components/dashboard/QuickAccess";
import { useAuth } from "../context/AuthContext";

export const DashboardPage: React.FC = () => {
  const { status } = useAuth();

  return (
    <div>
      {/* 1 — Cinematic hero (product message over the oil-well photograph) */}
      <HeroCarousel />

      {/* 2 — Headline metrics band (navy, adds depth under the hero) — live
          well data, so only shown once signed in */}
      {status === "authenticated" && <StatsStrip />}

      {/* 3 — "What we do" overview (editable copy) */}
      <PlatformOverview />

      {/* 4 — Platform capabilities */}
      <Capabilities />

      {/* 5 — Section launcher */}
      <QuickAccess />
    </div>
  );
};
