import { useEffect, useMemo, useState } from "react";
import { useAuth } from "./Auth";
import type { Flower } from "./data";
import { useAllFlowers } from "./stores";

type Line = { id: number; quantity: number };
const guestKey = "flore-cart-v1";

function readCart(key: string): Line[] {
  try {
    // Köhnə versiyadan yalnız məhsul ID-si və miqdar köçürülür.
    const saved = localStorage.getItem(key) ?? (key === guestKey ? localStorage.getItem("flore-cart") : null);
    const data: unknown = JSON.parse(saved || "[]");
    if (!Array.isArray(data)) return [];
    const ids = new Set<number>();
    const lines: Line[] = [];
    for (const row of data) {
      if (!Number.isSafeInteger(row?.id) || row.id < 1 || ids.has(row.id) ||
          !Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 99) continue;
      ids.add(row.id);
      lines.push({ id: row.id, quantity: row.quantity });
    }
    return lines;
  } catch { return []; }
}

function mergeLines(lines: Line[], changes: Line[]) {
  const counts = new Map(lines.map(({ id, quantity }) => [id, quantity]));
  for (const { id, quantity } of changes) {
    const next = Math.min(99, (counts.get(id) || 0) + quantity);
    if (next > 0) counts.set(id, next);
    else counts.delete(id);
  }
  return Array.from(counts, ([id, quantity]) => ({ id, quantity }));
}

export function useShopCart() {
  const { user } = useAuth();
  const key = user?.role === "user" ? guestKey + ":" + user.id : guestKey;
  const [stored, setStored] = useState(() => ({ key, lines: readCart(key) }));
  // Hesab dəyişəndə əvvəlki siyahını yeni açara yazmadan səbəti yenidən qur.
  if (key !== stored.key) {
    const guest = stored.key === guestKey ? stored.lines : [];
    setStored({ key, lines: mergeLines(readCart(key), guest) });
  }
  const { lines } = stored;
  const setLines = (next: Line[]) => setStored({ key, lines: next });
  const products = useAllFlowers();
  const cart = useMemo(() => lines.flatMap(({id, quantity}) => {
    const flower = products.find((p) => p.id === id);
    return flower ? [{ ...flower, quantity }] : [];
  }), [lines, products]);

  useEffect(() => {
    try {
      if (stored.key !== key) return;
      if (lines.length) localStorage.setItem(key, JSON.stringify(lines));
      else localStorage.removeItem(key);
      if (key !== guestKey) localStorage.removeItem(guestKey);
      localStorage.removeItem("flore-cart");
    } catch { /* Brauzer yaddaşı bağlı olsa da, cari seçim işləyir. */ }
  }, [key, stored.key, lines]);

  const add = (changes: Line[]) => setStored((previous) => ({
    key: previous.key, lines: mergeLines(previous.lines, changes),
  }));
  return {
    cart, add,
    change: (flower: Flower, delta: number) => add([{ id: flower.id, quantity: delta }]),
    missing: lines.length - cart.length,
    discardMissing: () => setLines(cart.map(({ id, quantity }) => ({ id, quantity }))),
    clear: () => setLines([]),
  };
}
