import type { Preparation } from "./pages/PreparationDetails";

// Lokal şəbəkədə (telefon daxil olmaqla) frontend eyni origin-dəki Vite proxy-dən istifadə edir.
// Production-da VITE_API_URL ilə ayrıca API ünvanı verilə bilər.
export const API: string = import.meta.env.VITE_API_URL || "/api";

export type User = {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  country_code?: string | null;
  birth_date?: string | null;
  is_admin: boolean;
  role: "user" | "admin" | "company";
  address?: string | null;
  loyalty_level?: string;
};
export type TokenOut = { access_token: string; token_type: string; user: User };

export type OrderOut = Preparation & {
  id: number;
  total: number;
  status: string;
  created_at: string;
  // Daimi müştəri endirimi (backend hesablayır)
  subtotal: number;
  discount: number;
  discount_percent: number;
  loyalty_level: string | null;
  delivery_minor?: number;
  payment_method?: string;
  address?: string | null;
  receiver_name?: string | null;
  receiver_phone?: string | null;
  items?: { product_id: number | null; name: string; unit_price: number; quantity: number }[];
};

// status 0 = serverə qoşulmaq olmadı, 422 = məlumat formatı səhvdir
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body) headers["Content-Type"] = "application/json";
  if (opts.token) headers["Authorization"] = `Bearer ${opts.token}`;

  let res: Response;
  try {
    res = await fetch(API + path, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError("Serverlə əlaqə qurulmadı. Bağlantını yoxlayıb yenidən cəhd edin.", 0);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data && typeof data.detail === "string" ? data.detail : "";
    const fallback = res.status === 422 ? "Məlumatların formatını yoxlayın." : "Sorğu tamamlanmadı. Yenidən cəhd edin.";
    throw new ApiError(detail || fallback, res.status);
  }
  return data as T;
}
