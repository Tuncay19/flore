import { useEffect, useSyncExternalStore } from "react";
import { api } from "./api";
import { flowers } from "./data";

// Backend əlçatmaz olsa da, saytın öz gülləri bu mağazaya aid göstərilir.
export const DEFAULT_STORE = "Ağ çiçəyim";

type StoreProduct = { id: number; store_name: string };

const ownIds = new Set(flowers.map((f) => f.id));
let names = new Map<number, string>();
let loaded = false;
let lastTry = 0;
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

// Mağaza adlarını bir dəfə yükləyir (uğursuz olsa 5 saniyədən tez təkrar cəhd etmir)
async function loadStoreNames() {
  if (loaded || Date.now() - lastTry < 5000) return;
  lastTry = Date.now();
  try {
    const list = await api<StoreProduct[]>("/catalog/products");
    names = new Map<number, string>(list.map((p) => [p.id, p.store_name] as [number, string]));
    loaded = true;
    listeners.forEach((l) => l());
  } catch {
    // server əlçatmazdırsa susqun qalırıq: standart mağaza adı göstərilir
  }
}

/** Məhsulun aid olduğu mağazanın (şirkətin) adı. */
export function useStoreName(productId: number): string | null {
  const map = useSyncExternalStore(subscribe, () => names);
  useEffect(() => {
    loadStoreNames();
  }, []);
  return map.get(productId) ?? (ownIds.has(productId) ? DEFAULT_STORE : null);
}

/** Məhsul kartında adın altında görünən mağaza yazısı. */
export function StoreLabel({ id }: { id: number }) {
  const name = useStoreName(id);
  return name ? <small className="store-name">{name}</small> : null;
}
