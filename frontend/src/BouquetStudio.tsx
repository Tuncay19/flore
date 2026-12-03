import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, History, Info, Minus, Plus, RefreshCw, Save, Send, Sparkles, Wand2 } from "lucide-react";
import { api } from "./api";
import { bouquetShapes, bouquetStyles, bouquetWrappings, selectionMatchesPlan, type BouquetPlan, type BouquetPlanVersion, type BouquetShape, type BouquetStyle, type BouquetWrapping } from "./bouquet";
import type { Flower } from "./data";
import "./bouquet.css";

type CartItem = Flower & { quantity: number };
type PreviewResult = { provider_status: string; preview_url: string | null; message: string };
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
  const [style, setStyle] = useState<BouquetStyle>(plan?.style ?? "Romantik");
  const [shape, setShape] = useState<BouquetShape>(plan?.shape ?? "Dairəvi");
  const [wrapping, setWrapping] = useState<BouquetWrapping>(plan?.wrapping ?? "Premium mat kağız");
  const [tone, setTone] = useState(plan?.color_tone ?? "Təbii");
  const [ribbon, setRibbon] = useState(plan?.ribbon_color ?? "Tünd bordo");
  const [instruction, setInstruction] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"plan" | "preview" | "refine" | "save" | "restore" | "" >("");
  const [versions, setVersions] = useState<BouquetPlanVersion[]>([]);
  const [chat, setChat] = useState<{ from: "assistant" | "user"; text: string }[]>([
    { from: "assistant", text: "Seçdiyiniz güllərin sayını dəyişdirmədən kompozisiya istiqamətini dəqiqləşdirə bilərik." },
  ]);
  const token = localStorage.getItem("token") || undefined;
  const selectionMatches = selectionMatchesPlan(cart, plan);
  const total = useMemo(() => cart.reduce((sum, item) => sum + item.price * item.quantity, 0), [cart]);

  useEffect(() => {
    if (!plan) return;
    setStyle(plan.style); setShape(plan.shape); setWrapping(plan.wrapping);
    setTone(plan.color_tone || "Təbii"); setRibbon(plan.ribbon_color || "Tünd bordo");
  }, [plan?.id]);

  const loadVersions = async (planId = plan?.id) => {
    if (!planId) { setVersions([]); return; }
    try { setVersions(await api<BouquetPlanVersion[]>(`/bouquet-plans/${planId}/versions`, { token })); } catch { setVersions([]); }
  };

  useEffect(() => { loadVersions(); }, [plan?.id]);

  const createPlan = async (alsoÖnizləmə: boolean) => {
    if (!cart.length) { setNotice("Əvvəlcə kataloqdan ən azı bir gül seçin."); return; }
    setBusy("plan"); setNotice("");
    try {
      const saved = await api<BouquetPlan>("/bouquet-plans", {
        method: "POST", token,
        body: { items: cart.map((item) => ({ product_id: item.id, quantity: item.quantity })), style, shape, wrapping, color_tone: tone === "Təbii" ? null : tone, ribbon_color: wrapping === "Lentli" ? ribbon : null },
      });
      setPlan(saved);
      loadVersions(saved.id);
      setNotice("Buket planı saxlanıldı. Seçilmiş gül növləri və miqdarları kilidlənib.");
      if (alsoÖnizləmə) await requestÖnizləmə(saved.id, saved);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Buket planı yaradıla bilmədi.");
    } finally { setBusy(""); }
  };

  const requestÖnizləmə = async (planId = plan?.id, planToUpdate = plan) => {
    if (!planId) return;
    setBusy("preview");
    try {
      const result = await api<PreviewResult>(`/bouquet-plans/${planId}/preview`, { method: "POST", token });
      setPlan(planToUpdate ? { ...planToUpdate, preview_url: result.preview_url, provider_status: result.provider_status } : null);
      setNotice(result.message);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Önizləmə hazırda yaradıla bilmədi.");
    } finally { setBusy(""); }
  };

  const refine = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!instruction.trim()) return;
    if (!plan) { setNotice("Düzəliş göndərməzdən əvvəl planı yaradın."); return; }
    const text = instruction.trim();
    setBusy("refine"); setNotice(""); setChat((items) => [...items, { from: "user", text }]);
    try {
      const saved = await api<BouquetPlan>(`/bouquet-plans/${plan.id}/refine`, { method: "POST", token, body: { instruction: text } });
      setPlan(saved); setInstruction("");
      loadVersions(saved.id);
      setChat((items) => [...items, { from: "assistant", text: `${saved.plan.composition_rules.at(-1) || "Kompozisiya qeydi yeniləndi."} Gül siyahısı və sayları qorundu.` }]);
    } catch (error) {
      const text = error instanceof Error ? error.message : "Düzəliş hazırda tətbiq edilmir.";
      setNotice(text); setChat((items) => [...items, { from: "assistant", text }]);
    } finally { setBusy(""); }
  };

  const attachToOrder = () => {
    if (!plan) { setNotice("Əvvəlcə buket planını yaradın."); return; }
    if (!selectionMatches) { setNotice("Gül seçimi dəyişib. Sifarişə keçməzdən əvvəl önizləməni yenidən yaradın."); return; }
    addToOrder(plan);
  };

  const savePlan = async () => {
    if (!plan) { setNotice("Əvvəlcə buket planını yaradın."); return; }
    setBusy("save");
    try {
      await api<BouquetPlanVersion>(`/bouquet-plans/${plan.id}/save`, { method: "POST", token });
      await loadVersions(plan.id);
      setNotice("Buket planı ayrıca versiya kimi yadda saxlanıldı.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Plan yadda saxlanmadı."); } finally { setBusy(""); }
  };

  const restorePrevious = async () => {
    if (!plan) { setNotice("Geri qayıtmaq üçün əvvəlcə buket planı yaradın."); return; }
    const previous = versions.find((version) => version.reason === "Düzəlişdən əvvəl") || versions[0];
    if (!previous) { setNotice("Geri qayıtmaq üçün hələ saxlanılmış versiya yoxdur."); return; }
    setBusy("restore");
    try {
      const restored = await api<BouquetPlan>(`/bouquet-plans/${plan.id}/versions/${previous.id}/restore`, { method: "POST", token });
      setPlan(restored); setNotice(`“${previous.reason}” versiyası bərpa edildi.`);
      await loadVersions(restored.id);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Versiya bərpa edilmədi."); } finally { setBusy(""); }
  };

  return <section className="bouquet-studio">
    <header className="studio-head"><button className="quiet-button" onClick={backToCatalog}><ArrowLeft size={16}/> Kataloqa qayıt</button><div><p className="eyebrow">FLORÈ AI BUKET STUDİYASI</p><h1>Seçimini<br/><em>kompozisiyaya çevir.</em></h1></div><p>Hazır buket deyil: aşağıdakı güllər və onların sayları florist üçün əsas spesifikasiyadır.</p></header>

    <div className="studio-layout">
      <aside className="studio-settings">
        <div className="studio-section-title"><p className="eyebrow">01 · SEÇİMİN</p><span>{cart.length} növ · {total} AZN</span></div>
        <div className="studio-flowers">{cart.length ? cart.map((item) => <article key={item.id}><img src={item.image} alt={item.name}/><div><b>{item.name}</b><small>{item.price} AZN / ədəd</small></div><div className="studio-counter"><button onClick={() => change(item, -1)} aria-label={`${item.name} sayını azalt`}><Minus size={13}/></button><strong>{item.quantity}</strong><button onClick={() => change(item, 1)} aria-label={`${item.name} sayını artır`}><Plus size={13}/></button></div></article>) : <div className="studio-empty"><Sparkles size={24}/><p>Hələ seçim yoxdur.</p><button onClick={backToCatalog}>Gülləri seç</button></div>}</div>
        <div className="studio-fields"><div><label>Üslub</label><div className="studio-chips">{bouquetStyles.map((item) => <button key={item} className={style === item ? "active" : ""} onClick={() => setStyle(item)}>{item}</button>)}</div></div><label>Forma<select value={shape} onChange={(event) => setShape(event.target.value as BouquetShape)}>{bouquetShapes.map((item) => <option key={item}>{item}</option>)}</select></label><label>Qablaşdırma<select value={wrapping} onChange={(event) => setWrapping(event.target.value as BouquetWrapping)}>{bouquetWrappings.map((item) => <option key={item}>{item}</option>)}</select></label><label>Rəng tonu<select value={tone} onChange={(event) => setTone(event.target.value)}>{colorTones.map((item) => <option key={item}>{item}</option>)}</select></label>{wrapping === "Lentli" && <label>Lent rəngi<select value={ribbon} onChange={(event) => setRibbon(event.target.value)}><option>Tünd bordo</option><option>Krem</option><option>Çəhrayı</option><option>Təbii yaşıl</option></select></label>}</div>
        <button className="primary studio-create" disabled={!cart.length || Boolean(busy)} onClick={() => createPlan(true)}>{busy === "plan" ? "Plan hazırlanır…" : <><Wand2 size={17}/> Önizləmə yarat</>}</button>
      </aside>

      <section className="studio-preview">
        <div className="preview-topline"><span>{plan?.preview_url ? "AI VİZUAL ÖNİZLƏMƏ" : "KOMPOZİSİYA PLANI"}</span>{plan && <small>{plan.style} · {plan.shape}</small>}</div>
        {plan?.preview_url ? <img className="studio-preview-image" src={plan.preview_url} alt="AI tərəfindən yaradılmış buket önizləməsi" /> : <div className="studio-preview-empty"><div className="preview-flower-grid">{cart.slice(0, 4).map((item) => <img src={item.image} alt="" key={item.id}/>)}</div><Sparkles size={22}/><h2>{plan ? "Vizual önizləmə üçün hazırlıq" : "Sənin buket eskizin"}</h2><p>{plan ? "Strukturlaşdırılmış plan saxlanılıb. Şəkil yaradan xidmət qoşulduqda burada yalnız bu plan əsasında görüntü yaranacaq." : "Gülləri seç, üslubu müəyyən et və önizləmə yaratmaq üçün planı saxla."}</p></div>}
        <div className="studio-disclaimer"><Info size={17}/><p>Bu görüntü AI tərəfindən yaradılmış vizual önizləmədir. Hazırlanan real buket seçilmiş güllərə əsasən floristin əl işi ilə formalaşdırılır.</p></div>
        {plan && <div className="studio-plan-note"><b>Kompozisiya qeydi</b><p>{plan.plan.composition_rules[1]}</p><small>{selectionMatches ? "Seçim planla uyğun gəlir." : "Səbətdəki seçim dəyişib; önizləməni yeniləyin."}</small></div>}
        <div className="studio-actions"><button className="quiet-button" disabled={!plan || Boolean(busy)} onClick={() => requestÖnizləmə()}><RefreshCw size={16}/> Yenidən yarat</button><button className="quiet-button" disabled={!plan || Boolean(busy)} onClick={savePlan}><Save size={16}/> {busy === "save" ? "Saxlanılır…" : "Yadda saxla"}</button><button className="quiet-button" disabled={!plan || !versions.length || Boolean(busy)} onClick={restorePrevious}><History size={16}/> {busy === "restore" ? "Bərpa edilir…" : "Əvvəlki versiyaya qayıt"}</button><button className="primary" disabled={!plan || !selectionMatches} onClick={attachToOrder}><Check size={16}/> Səbətə əlavə et <ArrowRight size={16}/></button></div>
        {notice && <p className="studio-notice" role="status">{notice}</p>}
      </section>

      <aside className="studio-chat"><div className="studio-section-title"><p className="eyebrow">03 · DÜZƏLİŞ</p><span>Qaydalı rejim</span></div><div className="studio-messages">{chat.map((item, index) => <p className={item.from} key={index}>{item.text}</p>)}</div><div className="studio-prompts"><button onClick={() => setInstruction("Pionları mərkəzə yerləşdir")}>Pionları mərkəzə yerləşdir</button><button onClick={() => setInstruction("Daha romantik göstər")}>Daha romantik göstər</button><button onClick={() => setInstruction("Qablaşdırmanı krem rəng et")}>Qablaşdırmanı krem rəng et</button></div><form onSubmit={refine}><label className="sr-only" htmlFor="bouquet-instruction">Kompozisiya düzəlişi</label><textarea id="bouquet-instruction" value={instruction} onChange={(event) => setInstruction(event.target.value)} maxLength={280} placeholder="Məsələn: lenti tünd bordo et"/><button aria-label="Düzəlişi tətbiq et" disabled={!plan || busy === "refine"}><Send size={17}/></button></form><small>Yalnız seçilmiş gül növləri və sayları qorunur; düzəliş kompozisiya istiqamətini dəyişir.</small></aside>
    </div>
  </section>;
}
