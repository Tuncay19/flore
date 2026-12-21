import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "./api";
import { useAuth } from "./Auth";
import { errorMessage, useLang } from "./i18n";
import { useToast } from "./toast";

type FavState = {
  ids: Set<number>;
  loading: boolean;
  isFav: (id: number) => boolean;
  toggle: (id: number) => Promise<void>;
};

const FavCtx = createContext<FavState | null>(null);

export function useFavorites(): FavState {
  const ctx = useContext(FavCtx);
  if (!ctx) throw new Error("FavoritesProvider tapılmadı (main.tsx-ə bax)");
  return ctx;
}

function guestFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem("flore-favorites") || "[]");
    return new Set<number>(Array.isArray(saved) ? saved.filter(id => Number.isSafeInteger(id) && id > 0) : []);
  } catch {
    return new Set<number>();
  }
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { token, openAuth, logout } = useAuth();
  const pending = useRef(new Set<number>());
  const active = useRef("");
  const { t } = useLang();
  const toast = useToast();
  const [guest, setGuest] = useState(guestFavorites);
  const [serverIds, setIds] = useState<Set<number>>(new Set);
  const ids = token ? serverIds : guest;
  const [loading, setLoading] = useState(!!token);

  useEffect(() => {
    active.current = token;
    pending.current = new Set();
    setIds(new Set());
    setLoading(!!token);
    if (!token) return;
    let off = false;
    api<{ id: number }[]>("/favorites", { token })
      .then(list => { if (!off) setIds(new Set(list.map(p => p.id))); })
      .catch(err => { if (!off) toast(errorMessage(err, t)); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; active.current = ""; };
  }, [token, t, toast]);

  useEffect(() => {
    if (!token) {
      try { localStorage.setItem("flore-favorites", JSON.stringify([...guest])); } catch { /* yaddaş bağlıdır */ }
    }
  }, [guest, token]);

  const toggle = useCallback(
    async (id: number) => {
      if (loading || pending.current.has(id)) return;
      const had = ids.has(id);
      // Dərhal göstəririk (optimistic), xəta olsa geri qaytarırıq
      const update = token ? setIds : setGuest;
      update((prev) => {
        const next = new Set(prev);
        if (had) next.delete(id);
        else next.add(id);
        return next;
      });
      if (!token) return;
      const requests = pending.current;
      requests.add(id);
      try {
        await api(`/favorites/${id}`, { method: had ? "DELETE" : "POST", token });
      } catch (err) {
        if (active.current !== token || requests !== pending.current) return;
        setIds((prev) => {
          const next = new Set(prev);
          if (had) next.add(id);
          else next.delete(id);
          return next;
        });
        if (err instanceof ApiError && err.status === 401) {
          logout();
          openAuth(t("err.session"));
        } else {
          toast(errorMessage(err, t));
        }
      } finally {
        requests.delete(id);
      }
    },
    [token, loading, ids, openAuth, logout, t, toast],
  );

  const value = useMemo<FavState>(
    () => ({ ids, loading, isFav: (id: number) => ids.has(id), toggle }),
    [ids, loading, toggle],
  );
  return <FavCtx.Provider value={value}>{children}</FavCtx.Provider>;
}
