import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, History, Minus, Plus, Save } from "lucide-react";
import { useLang } from "./i18n";
import { useAuth } from "./Auth";
import { api } from "./api";
import { bouquetShapes, bouquetStyles, bouquetWrappings, selectionMatchesPlan, type BouquetPlan, type BouquetPlanVersion, type BouquetShape, type BouquetStyle, type BouquetWrapping } from "./bouquet";
import type { Flower } from "./data";
import "./bouquet.css";

type CartItem = Flower & { quantity: number };
type Props = {
  cart: CartItem[];
  change: (flower: Flower, delta: number) => void;
  plan: BouquetPlan | null;
  setPlan: (plan: BouquetPlan | null) => void;
  backToCatalog: () => void;
  addToOrder: (plan: BouquetPlan) => void;
};

const colorTones = ["Təbii", "Krem", "Pudra çəhrayısı", "Ağ", "Tünd bordo"];

export default function BouquetStudio({ cart, change, plan, setPlan, backToCatalog, addToOrder }: Props) {
  const { locale } = useLang();
  const [style, setStyle] = useState<BouquetStyle>(plan?.style ?? "Romantik");
  const [shape, setShape] = useState<BouquetShape>(plan?.shape ?? "Dairəvi");
  const [wrapping, setWrapping] = useState<BouquetWrapping>(plan?.wrapping ?? "Premium mat kağız");
  const [tone, setTone] = useState(plan?.color_tone ?? "Təbii");
  const [ribbon, setRibbon] = useState(plan?.ribbon_color ?? "Tünd bordo");
  const [instruction, setInstruction] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [versions, setVersions] = useState<BouquetPlanVersion[]>([]);
  const [historyError, setHistoryError] = useState(false);
  const { token } = useAuth();
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const colorTone = tone === "Təbii" ? null : tone;
  const ribbonColor = wrapping === "Lentli" ? ribbon : null;
  const current = plan && selectionMatchesPlan(cart, plan) && style === plan.style
    && shape === plan.shape && wrapping === plan.wrapping && colorTone === plan.color_tone
    && (wrapping !== "Lentli" || ribbonColor === (plan.ribbon_color ?? "Tünd bordo"));

  useEffect(() => {
    if (!plan) return;
    setStyle(plan.style);
    setShape(plan.shape);
    setWrapping(plan.wrapping);
    setTone(plan.color_tone || "Təbii");
    setRibbon(plan.ribbon_color || "Tünd bordo");
  }, [plan]);

  useEffect(() => {
    let active = true;
    setVersions([]);
    setHistoryError(false);
    if (plan) {
      api<BouquetPlanVersion[]>(`/bouquet-plans/${plan.id}/versions`, { token })
        .then((values) => { if (active) setVersions(values); })
        .catch(() => { if (active) setHistoryError(true); });
    }
    return () => { active = false; };
  }, [plan, token]);

  async function update(action: "create" | "save" | "refine" | "restore", version?: number) {
    if (busy || !cart.length || (action !== "create" && !current)) return;
    setBusy(true);
    setNotice("");
    const post = { method: "POST", token };
    try {
      if (action === "create") {
        const saved = await api<BouquetPlan>("/bouquet-plans", {
          ...post,
          body: {
            items: cart.map(({ id, quantity }) => ({ product_id: id, quantity })),
            style, shape, wrapping, color_tone: colorTone, ribbon_color: ribbonColor,
          },
        });
        setPlan(saved);
        setNotice("Buket planı hazırdır.");
      } else if (plan) {
        const path = `/bouquet-plans/${plan.id}`;
        if (action === "save") {
          const saved = await api<BouquetPlanVersion>(path + "/save", post);
          setVersions((old) => [saved, ...old]);
          setNotice("Plan yadda saxlanıldı.");
        } else if (action === "refine") {
          setPlan(await api<BouquetPlan>(path + "/refine", { ...post, body: { instruction: instruction.trim() } }));
          setInstruction("");
          setNotice("Düzəliş plana əlavə edildi.");
        } else if (version) {
          setPlan(await api<BouquetPlan>(path + `/versions/${version}/restore`, post));
          setNotice("Versiya bərpa edildi.");
        }
      }
    } catch (error) {
      setNotice((error instanceof Error && error.message) || "Planı saxlamaq mümkün olmadı. Yenidən cəhd et.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="bouquet-studio">
    <button className="quiet-button" onClick={backToCatalog}><ArrowLeft size={16}/> Kataloqa qayıt</button>
    <h1>Buket studiyası</h1>
    {!cart.length ? <div className="studio-panel">
      <p>Hələ seçim yoxdur.</p>
      <button className="primary" onClick={backToCatalog}>Gülləri seç</button>
    </div> : <div className="studio-layout">
      <section className="studio-panel">
        <h2>Seçilmiş güllər</h2>
        {cart.map((item) => <article key={item.id} className="studio-line">
          <img src={item.image} alt=""/>
          <div><strong>{item.name}</strong><small>{item.price} AZN × {item.quantity}</small></div>
          <div className="studio-counter">
            <button disabled={busy} onClick={() => { setNotice(""); change(item, -1); }} aria-label={`${item.name} sayını azalt`}><Minus size={16}/></button>
            <strong>{item.quantity}</strong>
            <button disabled={busy || item.quantity >= 99} onClick={() => { setNotice(""); change(item, 1); }} aria-label={`${item.name} sayını artır`}><Plus size={16}/></button>
          </div>
        </article>)}
        <div className="studio-total"><span>Cəmi</span><strong>{total} AZN</strong></div>
        <fieldset disabled={busy} onChange={() => setNotice("")}>
          <legend>Üslub</legend>
          <div className="studio-chips">{bouquetStyles.map((item) =>
            <button key={item} aria-pressed={style === item} onClick={() => { setStyle(item); setNotice(""); }}>{item}</button>
          )}</div>
          <div className="studio-fields">
            <label>Forma<select value={shape} onChange={(e) => setShape(e.target.value as BouquetShape)}>
              {bouquetShapes.map((item) => <option key={item} value={item}>{item}</option>)}
            </select></label>
            <label>Qablaşdırma<select value={wrapping} onChange={(e) => setWrapping(e.target.value as BouquetWrapping)}>
              {bouquetWrappings.map((item) => <option key={item} value={item}>{item}</option>)}
            </select></label>
            <label>Rəng tonu<select value={tone} onChange={(e) => setTone(e.target.value)}>
              {colorTones.map((item) => <option key={item} value={item}>{item}</option>)}
            </select></label>
            {wrapping === "Lentli" && <label>Lentin rəngi<select value={ribbon} onChange={(e) => setRibbon(e.target.value)}>
              {colorTones.map((item) => <option key={item} value={item}>{item}</option>)}
            </select></label>}
          </div>
        </fieldset>
      </section>

      <section className="studio-panel" aria-busy={busy}>
        <h2>Buket planı</h2>
        {current && plan ? <>
          <dl className="plan-summary">
            <div><dt>Əsas gül</dt><dd>{plan.plan.focal_flower}</dd></div>
            <div><dt>Üslub</dt><dd>{plan.style}</dd></div>
            <div><dt>Forma</dt><dd>{plan.shape}</dd></div>
            <div><dt>Qablaşdırma</dt><dd>{plan.wrapping}</dd></div>
            {plan.color_tone && <div><dt>Rəng tonu</dt><dd>{plan.color_tone}</dd></div>}
            {plan.wrapping === "Lentli" && <div><dt>Lentin rəngi</dt><dd>{plan.ribbon_color}</dd></div>}
          </dl>
          {plan.latest_instruction && <p translate="no">{plan.latest_instruction}</p>}
          <form onSubmit={(event) => { event.preventDefault(); void update("refine"); }}>
            <label>Kompozisiya düzəlişi
              <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} minLength={3} maxLength={280}
                placeholder="Məsələn: lenti tünd bordo et" disabled={busy} rows={3}/>
            </label>
            <button className="inline-link" disabled={busy || instruction.trim().length < 3}>Düzəlişi tətbiq et</button>
          </form>
          <div className="studio-actions">
            <button className="quiet-button" disabled={busy} onClick={() => update("save")}><Save size={16}/> Yadda saxla</button>
            {versions.length > 0 && <details>
              <summary><History size={16}/> Versiyalar</summary>
              {versions.map((version) => <button key={version.id} disabled={busy} onClick={() => update("restore", version.id)}>
                {version.reason} · {new Date(version.created_at).toLocaleString(locale)} · {version.style} — Bərpa et
              </button>)}
            </details>}
          </div>
          {historyError && <p role="alert">Versiyaları yükləmək mümkün olmadı.</p>}
          <button className="primary" disabled={busy} onClick={() => addToOrder(plan)}>Sifarişə keç <ArrowRight size={17}/></button>
        </> : <>
          <p>{plan ? "Seçim dəyişib. Planı yeniləyin." : "Üslubu, formanı və qablaşdırmanı seçin. Florist buketi seçdiyiniz güllərdən hazırlayacaq."}</p>
          <button className="primary" disabled={busy} onClick={() => update("create")}>{plan ? "Planı yenilə" : "Planı yarat"}</button>
        </>}
        <p role="status">{busy ? "Gözləyin…" : notice}</p>
      </section>
    </div>}
  </section>;
}
