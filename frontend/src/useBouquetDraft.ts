import { useEffect, useRef, useState } from "react";
import { useAuth } from "./Auth";
import { api } from "./api";
import type { BouquetPlan } from "./bouquet";

// Planın məzmunu serverdədir. Cari vərəqdə yalnız identifikatoru və seçim saxlanır.
const key = "flore-plan";
type Saved = { id: string; attached: boolean };

function readDraft(): Saved | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    return typeof value?.id === "string" && /^[a-f0-9-]{36}$/i.test(value.id)
      && typeof value.attached === "boolean" ? value : null;
  } catch { return null; }
}

export function useBouquetDraft() {
  const { token } = useAuth();
  const lastSession = useRef(token);
  const [restore, setRestore] = useState(readDraft);
  const [plan, setPlan] = useState<BouquetPlan | null>(null);
  const [attached, setAttached] = useState(false);
  const [failed, setFailed] = useState(false);

  function clearPlan() {
    setPlan(null);
    setAttached(false);
    setRestore(null);
    setFailed(false);
    try { sessionStorage.removeItem(key); } catch { /* yalnız cari seçim */ }
  }

  useEffect(() => {
    const previous = lastSession.current;
    lastSession.current = token;
    if (previous && previous !== token) {
      clearPlan();
      return;
    }
    if (!restore) return;
    let active = true;
    api<BouquetPlan>(`/bouquet-plans/${restore.id}`, { token })
      .then(value => {
        if (!active) return;
        setPlan(value);
        setAttached(restore.attached);
        setRestore(null);
        setFailed(false);
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [restore, token]);

  function savePlan(value: BouquetPlan | null, include = false) {
    if (!value) return clearPlan();
    setPlan(value);
    setAttached(include);
    try { sessionStorage.setItem(key, JSON.stringify({ id: value.id, attached: include })); }
    catch { /* yalnız cari seçim */ }
  }

  return { plan, savePlan, clearPlan, attached, restoring: !!restore, failed,
    retry: () => { setFailed(false); setRestore(readDraft()); } };
}
