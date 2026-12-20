import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { useAuth } from "./Auth";
import { flowers, type Flower } from "./data";
import { imageUrl } from "./catalog";
import type { CartItem } from "./types";

type ServerCart = {
  items: {
    product_id: number;
    name: string;
    unit_price: number;
    image_url: string | null;
    quantity: number;
  }[];
};

// Serverin cavabını saytın CartItem formatına çevirir (gül məlumatı data.ts-dən götürülür)
function toCartItems(server: ServerCart): CartItem[] {
  const out: CartItem[] = [];
  for (const it of server.items) {
    // Saytın öz gülləri yerli məlumatdan (şəkil, tərcümə); şirkət məhsulları serverin cavabından
    const flower: Flower = flowers.find((f) => f.id === it.product_id) ?? {
      id: it.product_id,
      name: it.name,
      price: it.unit_price,
      image: imageUrl(it.image_url),
      palette: "",
      story: "",
      moods: [],
    };
    out.push({ ...flower, quantity: it.quantity });
  }
  return out;
}

/**
 * Səbət.
 *  - Qonaq: yalnız brauzerdə (state), əvvəlki kimi.
 *  - Daxil olmuş istifadəçi: hər dəyişiklik serverə də yazılır (/cart); səhifə yenilənəndə və
 *    başqa cihazdan girəndə səbət qalır. Girişdə qonaq səbəti hesaba birləşdirilir (/cart/merge).
 * Ekran dərhal yenilənir, sorğular növbə ilə göndərilir, son cavab ekrana yazılır.
 */
export function useCart() {
  const { token } = useAuth();
  const [cart, setCart] = useState<CartItem[]>([]);

  const cartRef = useRef(cart);
  cartRef.current = cart;
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const syncedFor = useRef<string | null>(null);

  const resync = useCallback(async (forToken: string) => {
    try {
      const s = await api<ServerCart>("/cart", { token: forToken });
      if (tokenRef.current === forToken) setCart(toCartItems(s));
    } catch {
      // server əlçatmazdırsa lokal səbət qalır
    }
  }, []);

  const run = useCallback(
    (forToken: string, call: () => Promise<ServerCart>) => {
      pending.current += 1;
      queue.current = queue.current.then(async () => {
        try {
          const s = await call();
          // yalnız sonuncu sorğunun cavabı ekrana yazılır (ara cavablar köhnə ola bilər)
          if (pending.current === 1 && tokenRef.current === forToken) setCart(toCartItems(s));
        } catch {
          if (pending.current === 1) await resync(forToken);
        } finally {
          pending.current -= 1;
        }
      });
    },
    [resync],
  );

  // Giriş / çıxış
  useEffect(() => {
    if (!token) {
      syncedFor.current = null;
      setCart([]);
      return;
    }
    if (syncedFor.current === token) return;
    syncedFor.current = token;

    const guestItems = cartRef.current.map((i) => ({
      product_id: i.id,
      quantity: i.quantity,
      selected_color: "",
    }));
    run(token, () =>
      api<ServerCart>("/cart/merge", { method: "POST", token, body: { items: guestItems } }),
    );
  }, [token, run]);

  // d = +1 (artır) və ya -1 (azalt); miqdar 0-a düşəndə gül səbətdən çıxır
  const change = useCallback(
    (f: Flower, d: number) => {
      setCart((a) => {
        const has = a.find((x) => x.id === f.id);
        if (!has && d > 0) return [...a, { ...f, quantity: 1 }];
        return a.flatMap((x) =>
          x.id !== f.id ? [x] : x.quantity + d > 0 ? [{ ...x, quantity: x.quantity + d }] : [],
        );
      });

      const t = tokenRef.current;
      if (!t || d === 0) return;

      if (d > 0) {
        run(t, () =>
          api<ServerCart>("/cart/items", {
            method: "POST",
            token: t,
            body: { product_id: f.id, quantity: d, selected_color: "" },
          }),
        );
      } else {
        run(t, () =>
          api<ServerCart>(`/cart/items/${f.id}`, { method: "PATCH", token: t, body: { delta: d } }),
        );
      }
    },
    [run],
  );

  // Sifariş tamamlananda (server səbətini backend özü təmizləyir)
  const clear = useCallback(() => setCart([]), []);

  return { cart, change, clear };
}
