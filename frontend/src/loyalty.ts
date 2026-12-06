import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { useAuth } from "./Auth";

export type Tier = {
  code: string;
  name: string;
  min_spent: number;
  discount_percent: number;
};

export type Loyalty = {
  level: Tier;
  total_spent: number;
  next_level: Tier | null;
  remaining_to_next: number;
  progress_percent: number;
  tiers: Tier[];
};

// Daxil olmuş istifadəçinin statusu və endirimi (GET /loyalty/me). Qonaq üçün data = null.
export function useLoyalty() {
  const { token } = useAuth();
  const [data, setData] = useState<Loyalty | null>(null);
  const [loading, setLoading] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!token) {
      setData(null);
      return;
    }

    let off = false;
    setLoading(true);

    api<Loyalty>("/loyalty/me", { token })
      .then((d) => {
        if (!off) setData(d);
      })
      .catch(() => {
        if (!off) setData(null);
      })
      .finally(() => {
        if (!off) setLoading(false);
      });

    return () => {
      off = true;
    };
  }, [token, version]);

  return { data, loading, reload };
}
