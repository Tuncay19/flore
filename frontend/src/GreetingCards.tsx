import { Flower2, Leaf, MoonStar, Check } from "lucide-react";

const templates = [
  { id: "rose", title: "Gül ləçəkləri", icon: Flower2, sample: "Sevgi ilə" },
  { id: "ivory", title: "Fil sümüyü", icon: Leaf, sample: "Ən xoş arzularla" },
  { id: "night", title: "Gecə səması", icon: MoonStar, sample: "Sənə özəl" },
] as const;
type Card = typeof templates[number]["id"];

export function GreetingCards({ style, onChange, note }: {
  style: Card; onChange: (style: Card) => void; note: string;
}) {
  const current = templates.find(t => t.id === style)!;
  return <>
    <div className="greeting-choices" role="group" aria-label="Təbrik kartının dizaynı">
      {templates.map(({ id, icon: Icon, title }) =>
        <button type="button" key={id} aria-pressed={id === style} onClick={() => onChange(id)}>
          <span className={`stationery ${id}`}><Icon size={24} />
            {id === style && <Check className="card-tick" size={16} />}
          </span>
          {title}
        </button>
      )}
    </div>
    <div className={`stationery card-preview ${style}`} aria-label="Təbrik kartına baxış">
      <current.icon size={32} />
      <p>{note.trim() || current.sample}</p>
      <span>Florè</span>
    </div>
  </>;
}
