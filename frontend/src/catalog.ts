import { useEffect, useMemo, useSyncExternalStore } from "react";
import { API, api } from "./api";
import { flowers as staticFlowers, type Flower } from "./data";

// Şəkli olmayan məhsul üçün sadə boz-çəhrayı yer tutucu
const PLACEHOLDER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'><rect width='400' height='400' fill='#f9dfdf'/>" +
      "<circle cx='200' cy='180' r='46' fill='#75003c' opacity='.25'/><circle cx='200' cy='180' r='16' fill='#75003c' opacity='.5'/>" +
      "<path d='M200 226v110' stroke='#75003c' stroke-opacity='.35' stroke-width='6'/></svg>",
  );

// Backend-də şəkil "/uploads/..." kimi saxlanılır; brauzerdə API ünvanı ilə açılır
export function imageUrl(path: string | null | undefined): string {
  if (!path) return PLACEHOLDER;
  return path.startsWith("/uploads/") ? `${API}${path}` : path;
}

type CompanyProduct = { id: number; name: string; price: number; image: string | null };

let extra: Flower[] = [];
let lastLoad = 0;
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

// Təsdiqlənmiş şirkətlərin məhsullarını yükləyir (5 saniyədən tez-tez təkrar sorğu göndərmir)
export async function refreshCatalog(force = false) {
  if (!force && Date.now() - lastLoad < 5000) return;
  lastLoad = Date.now();
  try {
    const list = await api<CompanyProduct[]>("/catalog/company-products");
    extra = list.map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      image: imageUrl(p.image),
      colors: [], // şirkət məhsullarında rəng seçimi yoxdur; rəng filtri aktiv olanda görünmürlər
    }));
    listeners.forEach((l) => l());
  } catch {
    // server əlçatmazdırsa yalnız saytın öz gülləri göstərilir
  }
}

/** Saytın öz gülləri (data.ts) + şirkətlərin əlavə etdiyi məhsullar. */
export function useCatalog() {
  const company = useSyncExternalStore(subscribe, () => extra);

  useEffect(() => {
    refreshCatalog();
  }, []);

  return useMemo(() => {
    const flowers = [...staticFlowers, ...company];
    const prices = flowers.map((f) => f.price);
    return { flowers, minPrice: Math.min(...prices), maxPrice: Math.max(...prices) };
  }, [company]);
}
