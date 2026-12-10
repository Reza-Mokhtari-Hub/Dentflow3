import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { apiGet } from "../lib/api";
import type { PublicBootstrapData } from "../types";

interface ClinicContextValue {
  data: PublicBootstrapData | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const ClinicContext = createContext<ClinicContextValue | null>(null);

export function ClinicProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PublicBootstrapData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiGet<PublicBootstrapData>("/api/public/bootstrap");
      setData(payload);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت اطلاعات کلینیک");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  return (
    <ClinicContext.Provider value={{ data, loading, error, refresh: loadBootstrap }}>
      {children}
    </ClinicContext.Provider>
  );
}

export function useClinic(): ClinicContextValue {
  const ctx = useContext(ClinicContext);
  if (!ctx) {
    throw new Error("useClinic must be used inside ClinicProvider");
  }
  return ctx;
}
