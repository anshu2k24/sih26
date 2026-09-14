import { BrowserRouter, Routes, Route, Navigate, NavLink } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ActiveWellProvider } from "./context/ActiveWellContext";
import { AppLayout } from "./components/shell/AppLayout";
import { ToastContainer } from "./components/ToastContainer";
import { DashboardPage } from "./pages/DashboardPage";
import { DemoLoginPage } from "./pages/DemoLoginPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { LiveTelemetryPage } from "./pages/LiveTelemetryPage";
import { MapPage } from "./pages/MapPage";
import { WellsPage } from "./pages/WellsPage";
import { AlertsPage } from "./pages/AlertsPage";
import { WorkerSafetyPage } from "./pages/WorkerSafetyPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { RAGSearchPage } from "./pages/RAGSearchPage";
import { RiskPage } from "./pages/RiskPage";

import { getDeviceDefaultRoute } from "./utils/device";

/* Dynamic Root Redirect based on device type */
function RootRedirect() {
  const target = getDeviceDefaultRoute();
  return <Navigate to={target} replace />;
}

/* Lightweight unauthorized view */
function UnauthorizedView() {
  return (
    <div className="min-h-screen grid place-items-center bg-[var(--bg)] p-6">
      <div className="max-w-md text-center bg-white border border-[var(--border)] rounded-lg p-10 shadow-[0_10px_40px_rgba(16,32,58,0.10)]">
        <h1 className="text-[22px] font-bold text-[var(--text)]">Access restricted</h1>
        <p className="mt-2 text-[14px] text-[var(--text-muted)]">
          You do not have permission to view this section.
        </p>
        <NavLink to="/dashboard" className="mt-6 inline-block px-4 py-2.5 rounded-md text-[13px] font-semibold text-white" style={{ background: "var(--blue)" }}>
          Back to Dashboard
        </NavLink>
      </div>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ActiveWellProvider>
          <Routes>
            {/* Public */}
            <Route path="/login" element={<DemoLoginPage />} />
            <Route path="/unauthorized" element={<UnauthorizedView />} />

            {/* Protected app (global top-nav shell) */}
            <Route element={<AppLayout />}>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/live" element={<LiveTelemetryPage />} />
              <Route path="/map" element={<MapPage />} />
              <Route path="/wells" element={<WellsPage />} />
              <Route path="/wells/:wellId" element={<WellsPage />} />
              <Route path="/worker-safety" element={<WorkerSafetyPage />} />
              <Route path="/incidents" element={<RiskPage />} />
              <Route path="/documents" element={<DocumentsPage />} />
              <Route path="/alerts" element={<AlertsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/rag" element={<RAGSearchPage />} />
            </Route>

            <Route path="*" element={<RootRedirect />} />
          </Routes>
          {/* Global ML anomaly toast notifications */}
          <ToastContainer />
        </ActiveWellProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
