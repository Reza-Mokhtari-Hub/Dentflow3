import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

interface RouterContextValue {
  pathname: string;
  search: string;
  query: URLSearchParams;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function normalizePathname(raw: string): string {
  const cleaned = raw.replace(/\/+$/, "");
  return cleaned === "" ? "/" : cleaned;
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [locationState, setLocationState] = useState(() => ({
    pathname: normalizePathname(window.location.pathname),
    search: window.location.search
  }));

  useEffect(() => {
    const onPopState = () => {
      setLocationState({
        pathname: normalizePathname(window.location.pathname),
        search: window.location.search
      });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const targetUrl = new URL(to, window.location.origin);
    const nextPathname = normalizePathname(targetUrl.pathname);
    const nextSearch = targetUrl.search;
    const fullTarget = `${nextPathname}${nextSearch}${targetUrl.hash}`;

    if (options?.replace) {
      window.history.replaceState(null, "", fullTarget);
    } else {
      window.history.pushState(null, "", fullTarget);
    }

    setLocationState({ pathname: nextPathname, search: nextSearch });

    if (targetUrl.hash) {
      const id = targetUrl.hash.slice(1);
      window.requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      });
    } else {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, []);

  const query = new URLSearchParams(locationState.search);

  return (
    <RouterContext.Provider
      value={{
        pathname: locationState.pathname,
        search: locationState.search,
        query,
        navigate
      }}
    >
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error("useRouter must be used inside RouterProvider");
  }
  return ctx;
}
