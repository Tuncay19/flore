export const orderStatuses = [
  { id: "request", label: "Təsdiq gözləyir" },
  { id: "new", label: "Qəbul edildi" },
  { id: "confirmed", label: "Təsdiqlənib" },
  { id: "preparing", label: "Hazırlanır" },
  { id: "delivering", label: "Yoldadır" },
  { id: "delivered", label: "Çatdırılıb" },
  { id: "completed", label: "Tamamlanıb" },
  { id: "refunded", label: "Məbləğ qaytarılıb" },
  { id: "cancelled", label: "Ləğv edilib" },
];

export const statusLabels: Record<string, string> = Object.fromEntries(
  orderStatuses.map(({ id, label }) => [id, label]),
);
