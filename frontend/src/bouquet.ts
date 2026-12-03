export const bouquetStyles = ["Romantik", "Minimal", "Klassik", "Premium", "Modern", "Pastel", "Dramatik", "Zərif"] as const;
export const bouquetShapes = ["Dairəvi", "Uzunsov", "Sərbəst", "Kaskad"] as const;
export const bouquetWrappings = ["Sadə kağız", "Premium mat kağız", "Lentli", "Qablaşdırmasız"] as const;

export type BouquetStyle = typeof bouquetStyles[number];
export type BouquetShape = typeof bouquetShapes[number];
export type BouquetWrapping = typeof bouquetWrappings[number];

export type BouquetLine = { product_id: number; name: string; quantity: number };
export type BouquetPlan = {
  id: string;
  items: BouquetLine[];
  plan: { focal_flower: string; composition_rules: string[]; visual_direction: string };
  style: BouquetStyle;
  shape: BouquetShape;
  wrapping: BouquetWrapping;
  color_tone: string | null;
  ribbon_color: string | null;
  latest_instruction: string | null;
  preview_url: string | null;
  provider_status: string;
  created_at: string;
  updated_at: string;
};

export type BouquetPlanVersion = {
  id: number;
  reason: string;
  created_at: string;
  preview_url: string | null;
  style: BouquetStyle;
  shape: BouquetShape;
  wrapping: BouquetWrapping;
};

export function selectionMatchesPlan(items: { id: number; quantity: number }[], plan: BouquetPlan | null) {
  if (!plan || items.length !== plan.items.length) return false;
  return items.every((item) => plan.items.some((line) => line.product_id === item.id && line.quantity === item.quantity));
}
