// Sifariş statusları (backend-dəki OrderStatus ilə eynidir)
export const ORDER_STATUSES = [
  { id: "new", label: "Qəbul edildi" },
  { id: "preparing", label: "Hazırlanır" },
  { id: "delivering", label: "Yoldadır" },
  { id: "delivered", label: "Çatdırılıb" },
  { id: "cancelled", label: "Ləğv edilib" },
] as const;

export type OrderStatusId = (typeof ORDER_STATUSES)[number]["id"];

// Normal gedişat (ləğv bu xəttdən kənardadır)
const STEPS = ORDER_STATUSES.slice(0, 4);

export const statusLabel = (id: string) =>
  ORDER_STATUSES.find((s) => s.id === id)?.label ?? id;

export function OrderStatusBadge({ status }: { status: string }) {
  return <span className={`ord-badge ord-${status}`}>{statusLabel(status)}</span>;
}

// Addım-addım gedişat xətti: Qəbul edildi, Hazırlanır, Yoldadır, Çatdırılıb
export function OrderProgress({ status }: { status: string }) {
  if (status === "cancelled") return null;
  const current = STEPS.findIndex((s) => s.id === status);

  return (
    <ol className="ord-steps">
      {STEPS.map((step, i) => (
        <li
          key={step.id}
          className={i <= current ? (i === current ? "done current" : "done") : ""}
        >
          {step.label}
        </li>
      ))}
    </ol>
  );
}
