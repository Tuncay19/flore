import { useEffect, useMemo, useSyncExternalStore } from "react";
import { API, api } from "./api";
import { flowers, type Flower } from "./data";

// Backend əlçatmaz olsa da, saytın öz gülləri bu mağazaya aid göstərilir.
export const DEFAULT_STORE = "Ağ çiçəyim";

type StoreProduct = {
  id: number;
  name: string;
  price: number;
  description: string;
  image: string | null;
  store_name: string;
};

// Şəkli olmayan məhsul üçün sadə yer tutucu
const PLACEHOLDER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'><rect width='400' height='400' fill='#f9dfdf'/>" +
      "<circle cx='200' cy='180' r='46' fill='#75003c' opacity='.25'/><circle cx='200' cy='180' r='16' fill='#75003c' opacity='.5'/>" +
      "<path d='M200 226v110' stroke='#75003c' stroke-opacity='.35' stroke-width='6'/></svg>",
  );

// Şirkət şəkli backend-də "/uploads/..." kimi saxlanılır; brauzerdə API ünvanı ilə açılır
export function imageUrl(path: string | null | undefined): string {
  if (!path) return PLACEHOLDER;
  return path.startsWith("/uploads/") ? `${API}${path}` : path;
}

const ownIds = new Set(flowers.map((f) => f.id));

function toFlower(p: StoreProduct): Flower {
  return {
    id: p.id,
    name: p.name,
    price: p.price,
    image: imageUrl(p.image),
    moods: [], // şirkət məhsullarında əhval yoxdur: əhval filtri seçiləndə görünmürlər
    palette: "",
    story: p.description || "",
  };
}

type State = { names: Map<number, string>; extra: Flower[] };

let state: State = { names: new Map<number, string>(), extra: [] };
let lastTry = 0;
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Mağaza adlarını və şirkət məhsullarını yükləyir (5 saniyədən tez-tez təkrar sorğu göndərmir). */
export async function refreshStores(force = false) {
  if (!force && Date.now() - lastTry < 5000) return;
  lastTry = Date.now();
  try {
    const products = await api<StoreProduct[]>("/catalog/products");
    // Köhnə API ilə işləyən müştərilərdə də yalnız məlum sınaq məhsulunu gizlət.
    const list = products.filter(p => !(p.name.trim().toLowerCase() === "qirmizi gul buketi"
      && p.description?.trim() === "kjuhygt" && p.price === 25));
    state = {
      names: new Map<number, string>(list.map((p) => [p.id, p.store_name] as [number, string])),
      // Saytın öz gülləri (data.ts) təkrar göstərilməsin; yalnız şirkət məhsulları əlavə olunur
      extra: list.filter((p) => !ownIds.has(p.id)).map(toFlower),
    };
    listeners.forEach((l) => l());
  } catch {
    // server əlçatmazdırsa yalnız saytın öz gülləri və standart mağaza adı göstərilir
  }
}

function useStores(): State {
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    refreshStores();
  }, []);
  return s;
}

/** Məhsulun aid olduğu mağazanın (şirkətin) adı. */
export function useStoreName(productId: number): string | null {
  const { names } = useStores();
  return names.get(productId) ?? (ownIds.has(productId) ? DEFAULT_STORE : null);
}

/** Saytın öz gülləri (data.ts) + təsdiqlənmiş şirkətlərin məhsulları. */
export function useAllFlowers(): Flower[] {
  const { extra } = useStores();
  return useMemo(() => [...flowers, ...extra], [extra]);
}

/** Məhsul kartında adın altında görünən mağaza yazısı. */
export function StoreLabel({ id }: { id: number }) {
  const name = useStoreName(id);
  return name ? <small className="store-name">{name}</small> : null;
}
