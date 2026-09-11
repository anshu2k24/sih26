/**
 * Demo/mock authentication for the frontend-first phase.
 *
 * This deliberately does NOT talk to Supabase or any backend. It stores a
 * simple flag in localStorage so the Login → Dashboard flow works visually.
 * The real AuthContext (src/context/AuthContext.tsx) is left intact so the
 * backend team can swap this out later by pointing components at that instead.
 */
import React, { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export interface MockProfile {
  name: string;
  role: string;
  email: string;
  initials: string;
}

export type MockStatus = "authenticated" | "unauthenticated";

interface MockAuthValue {
  status: MockStatus;
  profile: MockProfile | null;
  login: (email?: string, password?: string) => void;
  logout: () => void;
}

const STORAGE_KEY = "oris_demo_auth";

const demoProfile: MockProfile = {
  name: "A. Mookerjee",
  role: "Drilling Engineer",
  email: "a.mookerjee@oris.gov.in",
  initials: "AM",
};

const MockAuthContext = createContext<MockAuthValue | undefined>(undefined);

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export const MockAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [authed, setAuthed] = useState<boolean>(readStored);

  const login = useCallback((_email?: string, _password?: string) => {
    try { localStorage.setItem(STORAGE_KEY, "1"); } catch { /* ignore */ }
    setAuthed(true);
  }, []);

  const logout = useCallback(() => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    setAuthed(false);
  }, []);

  const value: MockAuthValue = {
    status: authed ? "authenticated" : "unauthenticated",
    profile: authed ? demoProfile : null,
    login,
    logout,
  };

  return <MockAuthContext.Provider value={value}>{children}</MockAuthContext.Provider>;
};

export function useMockAuth(): MockAuthValue {
  const ctx = useContext(MockAuthContext);
  if (!ctx) throw new Error("useMockAuth must be used within MockAuthProvider");
  return ctx;
}

export { demoProfile };
