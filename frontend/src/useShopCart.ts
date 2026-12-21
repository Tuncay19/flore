import { useEffect, useMemo, useState } from "react";
import type { Flower } from "./data";
import { useAllFlowers } from "./stores";

type Line = { id: number; quantity: number };
const key = "flore-cart-v1";

function readCart(): Line[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) || "[]");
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

export function useShopCart() {
  const [lines, setLines] = useState(readCart);
  const products = useAllFlowers();
  const cart = useMemo(() => lines.flatMap(({id, quantity}) => {
    const flower = products.find((p) => p.id === id);
    return flower ? [{ ...flower, quantity }] : [];
  }), [lines, products]);

  useEffect(() => {
    try {
      if (lines.length) localStorage.setItem(key, JSON.stringify(lines));
      else localStorage.removeItem(key);
    } catch { /* Brauzer yaddaşı bağlı olsa da, cari seçim işləyir. */ }
  }, [lines]);

  const add = (changes: Line[]) => setLines((previous) => {
    const counts = new Map(previous.map(({id, quantity}) => [id, quantity]));
    for (const { id, quantity } of changes) {
      const next = Math.min(99, (counts.get(id) || 0) + quantity);
      if (next > 0) counts.set(id, next);
      else counts.delete(id);
    }
    return Array.from(counts, ([id, quantity]) => ({ id, quantity }));
  });
  return {
    cart, add,
    change: (flower: Flower, delta: number) => add([{ id: flower.id, quantity: delta }]),
    missing: lines.length - cart.length,
    discardMissing: () => setLines(cart.map(({ id, quantity }) => ({ id, quantity }))),
    clear: () => setLines([]),
  };
}
