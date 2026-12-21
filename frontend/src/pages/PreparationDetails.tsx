export type Preparation = {
  delivery_date?: string | null;
  delivery_slot?: string | null;
  note?: string | null;
  card_style?: "rose" | "ivory" | "night" | null;
  bouquet?: {
    style: string;
    shape: string;
    wrapping: string;
    color_tone: string | null;
    ribbon_color: string | null;
    latest_instruction: string | null;
  } | null;
};

const titles = { rose: "Gül ləçəkləri", ivory: "Fil sümüyü", night: "Gecə səması" };

export default function PreparationDetails({ order }: { order: Preparation }) {
  const { bouquet, delivery_date, delivery_slot, card_style, note } = order;
  const when = [delivery_date?.split("-").reverse().join("."), delivery_slot].filter(Boolean).join(" · ");
  if (!bouquet && !when && !card_style && !note) return null;
  return <details className="preparation-details">
    <summary>Hazırlanma və çatdırılma</summary>
    {when && <p>{when}</p>}
    {bouquet && <>
      <p><span>{bouquet.style}</span> · <span>{bouquet.shape}</span> · <span>{bouquet.wrapping}</span>{bouquet.color_tone && <> · <span>{bouquet.color_tone}</span></>}</p>
      {bouquet.ribbon_color && <p>Lent · {bouquet.ribbon_color}</p>}
      {bouquet.latest_instruction && <p translate="no">{bouquet.latest_instruction}</p>}
    </>}
    {card_style && <p>Təbrik kartı · {titles[card_style]}</p>}
    {note && <p translate="no">{note}</p>}
  </details>;
}
