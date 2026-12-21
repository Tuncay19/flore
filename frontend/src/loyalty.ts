import { useEffect, useState } from "react";
import { api } from "./api";
import { useAuth } from "./Auth";

export type Tier = {
  code: string;
  name: string;
  min_spent: number;
  discount_percent: number;
};

export type Loyalty = {
  level: string;
  discount_percent: number;
  next_level: string | null;
  completed_spend_minor: number;
  amount_to_next_minor: number | null;
  tiers: Tier[];
};

// Daxil olmuş istifadəçinin statusu və endirimi (GET /loyalty/me). Qonaq üçün data = null.
export function useLoyalty(reload = 0) {
  const { token } = useAuth();
  const [data, setData] = useState<Loyalty | null>(null);
  const [loading, setLoading] = useState(false);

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
  }, [token, reload]);

  return { data, loading };
}
