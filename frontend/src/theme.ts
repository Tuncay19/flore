import { useCallback, useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const KEY = "flore-theme";

// Seçim yadda saxlanılır; seçilməyibsə həmişə açıq rejim (sistem rejiminə görə birdən dəyişmir)
function initial(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // localStorage əlçatmazdırsa açıq rejim
  }
  return "light";
}

let current: Theme = initial();
// Modul yüklənəndə tətbiq olunur, yəni ilk render-dən əvvəl (səhifə "yanıb-sönmür")
document.documentElement.dataset.theme = current;

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function setTheme(next: Theme) {
  current = next;
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // saxlanıla bilməsə də rejim cari sessiyada işləyir
  }
  listeners.forEach((l) => l());
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => current);
  const toggle = useCallback(() => setTheme(current === "dark" ? "light" : "dark"), []);
  return { theme, toggle };
}
