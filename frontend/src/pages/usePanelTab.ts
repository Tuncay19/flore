import { useEffect, useState } from "react";

export function usePanelTab<T extends string>(tabs: readonly T[], fallback: T) {
  const read = () => {
    const query = new URLSearchParams(location.search);
    const tab = query.get("tab") as T | null;
    return query.get("view") === "dashboard" && tab && tabs.includes(tab) ? tab : fallback;
  };
  const [active, setActive] = useState<T>(read);
  useEffect(() => {
    const navigate = () => setActive(read());
    window.addEventListener("popstate", navigate);
    return () => window.removeEventListener("popstate", navigate);
  }, [tabs, fallback]);

  function select(tab: T) {
    const url = new URL(location.href);
    url.searchParams.set("view", "dashboard");
    url.searchParams.set("tab", tab);
    if (url.href !== location.href) history.pushState({ flore: true }, "", url);
    setActive(tab);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  return [active, select] as const;
}
