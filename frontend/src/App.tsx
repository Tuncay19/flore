import { FormEvent, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Check, ChevronRight, Clock3, Flower2, Heart, Menu, MessageCircle, Minus, Moon, Plus, Search, Send, ShoppingBag, Sparkles, Sun, Trash2, Truck, X } from "lucide-react";
import { flowers, moods, type Flower, type Mood } from "./data";
import { AuthModal, useAuth } from "./Auth";
import { api, type User } from "./api";
import { applyLocale, type Locale } from "./locale";
import "./auth.css";
import "./locale.css";
import "./dashboards.css";
import { StoreLabel, useAllFlowers } from "./stores";
import "./stores.css";
import "./catalog.css";

const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const CompanyDashboard = lazy(() => import("./pages/CompanyDashboard"));
const CompanyRegister = lazy(() => import("./pages/CompanyRegister"));
const UserDashboard = lazy(() => import("./pages/UserDashboard"));

type View = "home" | "catalog" | "services" | "decor" | "delivery" | "assistant" | "planner" | "favorites" | "loyalty" | "account" | "dashboard" | "checkout";
type CartItem = Flower & { quantity: number };
type Occasion = { id: number; title: string; person: string; date: string; reminder: string };
type ChatMessage = { from: "assistant" | "user"; text: string };
type DeliveryZone = "" | "central" | "outer";
type Quote = { subtotal_minor: number; delivery_minor: number; discount_minor: number; total_minor: number; loyalty_label: string | null; discount_percent: number };
type Order = { id: number; status: string; total_minor: number };
type Loyalty = { level: string; discount_percent: number; completed_spend_minor: number; next_level: string | null; amount_to_next_minor: number | null; history: { previous_level: string | null; new_level: string; reason: string; created_at: string }[] };

const price = (value: number) => `${value} AZN`;
const minorPrice = (value: number) => `${(value / 100).toFixed(2).replace(".00", "")} AZN`;
const azMonth = (date: string) => ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avq", "sen", "okt", "noy", "dek"][new Date(`${date}T00:00:00`).getMonth()];
const storage = <T,>(key: string, fallback: T): T => {
  try { const saved = localStorage.getItem(key); return saved ? JSON.parse(saved) as T : fallback; } catch { return fallback; }
};
const validViews: View[] = ["home", "catalog", "services", "decor", "delivery", "assistant", "planner", "favorites", "loyalty", "account", "dashboard", "checkout"];

function makeSuggestion(budget: number, mood?: Mood) {
  const pool = mood ? flowers.filter((flower) => flower.moods.includes(mood)) : flowers;
  const sorted = [...pool].sort((a, b) => a.price - b.price);
  const selected: CartItem[] = [];
  let remaining = Math.max(0, budget);
  for (const flower of sorted) {
    const quantity = Math.floor(remaining / flower.price);
    if (quantity > 0) { selected.push({ ...flower, quantity: Math.min(quantity, 5) }); remaining -= flower.price * Math.min(quantity, 5); }
    if (selected.length >= 3) break;
  }
  return selected;
}

export default function App() {
  const requested = new URLSearchParams(window.location.search).get("view") as View | null;
  const [view, setView] = useState<View>(requested && validViews.includes(requested) ? requested : "home");
  const [cart, setCart] = useState<CartItem[]>(() => storage("flore-cart", []));
  const [favorites, setFavorites] = useState<number[]>(() => storage("flore-favorites", []));
  const [occasions, setOccasions] = useState<Occasion[]>(() => storage("flore-occasions", []));
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState("");
  const [companyRegisterOpen, setCompanyRegisterOpen] = useState(false);
  const [dashboardTab, setDashboardTab] = useState<"overview" | "orders">("overview");
  const [locale, setLocale] = useState<Locale>(() => (localStorage.getItem("flore-locale") as Locale) || "az");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("flore-theme");
    return saved === "light" || saved === "dark" ? saved : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  });
  // Açılış ekranı yalnız tətbiq yenidən yüklənəndə göstərilir; daxili naviqasiya onu təkrarlamır.
  const [splash, setSplash] = useState(true);
  const { user, setSession, logout, authOpen, openAuth, closeAuth } = useAuth();
  const total = useMemo(() => cart.reduce((sum, item) => sum + item.price * item.quantity, 0), [cart]);
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => localStorage.setItem("flore-cart", JSON.stringify(cart)), [cart]);
  useEffect(() => localStorage.setItem("flore-favorites", JSON.stringify(favorites)), [favorites]);
  useEffect(() => localStorage.setItem("flore-occasions", JSON.stringify(occasions)), [occasions]);
  useEffect(() => {
    const onPopState = () => {
      const next = new URLSearchParams(window.location.search).get("view") as View | null;
      setView(next && validViews.includes(next) ? next : "home");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    localStorage.setItem("flore-locale", locale);
    const update = () => applyLocale(document.body, locale);
    update();
    if (locale === "az") return;
    const observer = new MutationObserver(update);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "aria-label", "title"] });
    return () => observer.disconnect();
  }, [locale]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("flore-theme", theme);
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = theme === "dark" ? "#1c1118" : "#f3f8ed";
  }, [theme]);
  useEffect(() => {
    if (!user) return;
    api<{ id: number }[]>("/favorites", { token: localStorage.getItem("token") || undefined })
      .then((saved) => setFavorites(saved.map((item) => item.id)))
      .catch(() => undefined);
  }, [user]);
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2600); };
  const go = (next: View) => {
    setView(next);
    setMenu(false);
    const url = new URL(window.location.href);
    if (next === "home") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    if (url.toString() !== window.location.href) window.history.pushState({ view: next }, "", url);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const change = (flower: Flower, delta: number) => setCart((items) => {
    const current = items.find((item) => item.id === flower.id);
    if (!current && delta > 0) return [...items, { ...flower, quantity: 1 }];
    return items.flatMap((item) => {
      if (item.id !== flower.id) return [item];
      const nextQuantity = item.quantity + delta;
      if (nextQuantity <= 0) return [];
      return nextQuantity <= 99 ? [{ ...item, quantity: nextQuantity }] : [item];
    });
  });
  const addSelection = (selection: CartItem[]) => { setCart((items) => {
    const next = [...items]; selection.forEach((choice) => { const found = next.find((item) => item.id === choice.id); if (found) found.quantity += choice.quantity; else next.push(choice); }); return next;
  }); notify("Seçim səbətə əlavə edildi."); };
  const toggleFavorite = (id: number) => {
    const alreadySaved = favorites.includes(id);
    setFavorites((items) => alreadySaved ? items.filter((item) => item !== id) : [...items, id]);
    if (user) api(`/favorites/${id}`, { method: alreadySaved ? "DELETE" : "POST", token: localStorage.getItem("token") || undefined }).catch(() => undefined);
  };
  const registerCompany = () => {
    setMenu(false);
    setCompanyRegisterOpen(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const dismissSplash = () => setSplash(false);

  const accountRole = user?.role?.toLowerCase();
  const panelFallback = <div className="dash-scope" style={{ padding: "48px 24px", textAlign: "center" }}>Yüklənir…</div>;
  if (user?.is_admin || accountRole === "admin") return <Suspense fallback={panelFallback}><div className="dash-scope"><PanelThemeToggle theme={theme} setTheme={setTheme} /><AdminDashboard /></div></Suspense>;
  if (accountRole === "company") return <Suspense fallback={panelFallback}><div className="dash-scope"><PanelThemeToggle theme={theme} setTheme={setTheme} /><CompanyDashboard /></div></Suspense>;
  if (view === "dashboard" && user) return <Suspense fallback={panelFallback}><div className="dash-scope"><UserDashboard onBack={() => go("home")} initialTab={dashboardTab} />{toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}</div></Suspense>;
  if (companyRegisterOpen) return <Suspense fallback={panelFallback}><div className="dash-scope"><PanelThemeToggle theme={theme} setTheme={setTheme} /><CompanyRegister onBack={() => { setCompanyRegisterOpen(false); window.scrollTo({ top: 0, behavior: "instant" }); }} /></div></Suspense>;

  return <div className="app-shell">
    {splash && <Splash dismiss={dismissSplash} />}
    <div className="announcement-bar"><span>Florè · Bakı</span><p>Gül seçimi, özəl günlər və düşünülmüş detallar</p><button onClick={() => go("catalog")}>Kataloqa keç <ArrowRight size={14}/></button></div>
    <Header registerCompany={registerCompany} view={view} go={go} count={count} menu={menu} setMenu={setMenu} openCart={() => setDrawer(true)} userName={user?.full_name} openAuth={openAuth} logout={logout} locale={locale} setLocale={setLocale} theme={theme} setTheme={setTheme} />
    <main>
      {view === "home" && <Home go={go} />}
      {view === "catalog" && <Catalog cart={cart} change={change} favorites={favorites} toggleFavorite={toggleFavorite} go={go} />}
      {view === "services" && <Services go={go} />}
      {view === "decor" && <DecorGallery />}
      {view === "delivery" && <Delivery go={go} />}
      {view === "assistant" && <Assistant addSelection={addSelection} go={go} />}
      {view === "planner" && <Planner occasions={occasions} setOccasions={setOccasions} go={go} user={user} />}
      {view === "favorites" && <Favorites favorites={favorites} change={change} toggleFavorite={toggleFavorite} go={go} />}
      {view === "loyalty" && <LoyaltyPage user={user} openAuth={openAuth} />}
      {view === "account" && <AccountPage user={user} openAuth={openAuth} go={go} />}
      {view === "dashboard" && <Suspense fallback={panelFallback}><div className="dash-scope"><UserDashboard onBack={() => go("home")} initialTab={dashboardTab} /></div></Suspense>}
      {view === "checkout" && <Checkout cart={cart} total={total} change={change} go={go} user={user} complete={(order) => { setCart([]); notify(`Sorğu #${order.id} qeydə alındı.`); if (user) { setDashboardTab("orders"); go("dashboard"); } else go("home"); }} />}
    </main>
    {view === "catalog" && cart.length > 0 && !drawer && !menu && !authOpen && (
      <button type="button" className="catalog-checkout-float" onClick={() => go("checkout")}>
        <ShoppingBag size={19}/><span>Sifarişi tamamla</span>
        <b>{count} gül · {minorPrice(Math.round(total * 100))}</b><ArrowRight size={17}/>
      </button>
    )}
    <Cart drawer={drawer} close={() => setDrawer(false)} cart={cart} total={total} change={change} go={go} />
    <AuthModal open={authOpen} close={closeAuth} onSession={setSession} registerCompany={registerCompany} />
    {toast && <div className="toast" role="status"><Check size={16} />{toast}</div>}
    <Footer go={go} registerCompany={registerCompany} />
  </div>;
}

function PanelThemeToggle({ theme, setTheme }: { theme: "light" | "dark"; setTheme: (theme: "light" | "dark") => void }) {
  const dark = theme === "dark";
  return <button className="panel-theme-toggle" type="button" onClick={() => setTheme(dark ? "light" : "dark")} aria-label={dark ? "Açıq rejimə keç" : "Tünd rejimə keç"} title={dark ? "Açıq rejim" : "Tünd rejim"}>
    {dark ? <Sun size={18} /> : <Moon size={18} />}
  </button>;
}

function Header({ registerCompany, view, go, count, menu, setMenu, openCart, userName, openAuth, logout, locale, setLocale, theme, setTheme }: { registerCompany: () => void; view: View; go: (view: View) => void; count: number; menu: boolean; setMenu: (value: boolean) => void; openCart: () => void; userName?: string; openAuth: () => void; logout: () => void; locale: Locale; setLocale: (locale: Locale) => void; theme: "light" | "dark"; setTheme: (theme: "light" | "dark") => void }) {
  const links: { label: string; value: View }[] = [{ label: "Güllər", value: "catalog" }, { label: "Xidmətlər", value: "services" }, { label: "Dekor", value: "decor" }, { label: "Çatdırılma", value: "delivery" }];
  const secondary: { label: string; value: View }[] = [{ label: "Hesab", value: "account" }, { label: "Özəl günlər", value: "planner" }, { label: "Süni intellekt köməkçisi", value: "assistant" }, { label: "Statuslar", value: "loyalty" }, { label: "Sevimlilər", value: "favorites" }];
  return <header className="site-header"><button className="brand" onClick={() => go("home")} aria-label="Florè ana səhifə">Florè</button><nav className="desktop-nav">{links.map((link) => <button className={view === link.value ? "active" : ""} key={link.value} onClick={() => go(link.value)}>{link.label}</button>)}</nav><div className="header-actions"><label className="locale-picker"><span className="sr-only">Dil</span><select aria-label="Dil seçin" value={locale} onChange={(event) => setLocale(event.target.value as Locale)}><option value="az">AZ</option><option value="ru">RU</option><option value="en">EN</option></select></label><button className="theme-toggle" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Açıq rejimə keç" : "Tünd rejimə keç"} aria-pressed={theme === "dark"} title={theme === "dark" ? "Açıq rejim" : "Tünd rejim"}>{theme === "dark" ? <Sun size={17}/> : <Moon size={17}/>}</button>{userName ? <button className="account-action" onClick={() => go("dashboard")} title="Hesab bölməsi">{userName.split(" ")[0]}</button> : <button className="account-action" onClick={openAuth}>Daxil ol</button>}<button className="text-action" onClick={() => go("favorites")} aria-label="Sevimlilər"><Heart size={18} /><span>Sevimlilər</span></button><button className="bag-button" onClick={openCart} aria-label="Səbəti aç"><ShoppingBag size={19} /><b>{count}</b></button><button className="menu-button" onClick={() => setMenu(!menu)} aria-label={menu ? "Menyunu bağla" : "Menyunu aç"}>{menu ? <X /> : <Menu />}</button></div><nav className={menu ? "mobile-nav open" : "mobile-nav"}>{[...links, ...secondary].map((link) => <button key={link.value} onClick={() => go(link.value)}>{link.label}<ChevronRight size={18} /></button>)}{!userName && <button onClick={registerCompany}>Şirkət kimi qeydiyyat<ChevronRight size={18} /></button>}{userName && <button onClick={logout}>Hesabdan çıx<ChevronRight size={18} /></button>}</nav></header>;
}

function Splash({ dismiss }: { dismiss: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const beginExit = window.setTimeout(() => {
      if (reducedMotion) dismissRef.current();
      else setLeaving(true);
    }, reducedMotion ? 2500 : 2050);
    const finishExit = window.setTimeout(() => dismissRef.current(), 2500);
    const skip = (event: KeyboardEvent) => {
      if (["Escape", "Enter", " "].includes(event.key)) dismissRef.current();
    };
    window.addEventListener("keydown", skip);
    return () => { window.clearTimeout(beginExit); window.clearTimeout(finishExit); window.removeEventListener("keydown", skip); };
  }, []);

  return <button className={`splash${leaving ? " splash--leaving" : ""}`} onClick={() => dismissRef.current()} aria-label="Florè açılış ekranını ötür"><span className="splash-mark" aria-hidden="true"><i>✦</i><b>Florè</b><em/></span><span className="splash-skip">Ötmək üçün toxunun</span></button>;
}

function Home({ go }: { go: (view: View) => void }) {
  const featured = [flowers[2], flowers[7], flowers[13]];
  return <>
    <section className="hero reference-hero"><div className="hero-copy"><p className="eyebrow">BAKI · FƏRDİ GÜL SEÇİMİ</p><h1>Hər hissin<br/><em>öz çiçəyi var.</em></h1><p className="hero-text">Sevdiyin gülləri seç, miqdarını müəyyən et. Florè seçimini sənin üçün sadə və yaddaqalan edir.</p><div className="hero-actions"><button className="primary" onClick={() => go("catalog")}>Gülləri kəşf et <ArrowRight size={18} /></button><button className="quiet-button" onClick={() => go("assistant")}><Sparkles size={17} />Köməkçi ilə seç</button></div><span className="hero-index">FƏRDİ SEÇİM · BAKI</span></div><div className="hero-art"><div className="hero-wash"/><img src={flowers[2].image} alt="Açıq çəhrayı pion" fetchPriority="high"/><span className="art-caption">öz seçimin.<br/>öz hekayən.</span><div className="hero-orbit">Florè · fərdi seçim · Florè · fərdi seçim ·</div></div><span className="hero-side-note">Hər gülün öz hekayəsi var</span></section>
    <section className="value-strip"><article><Flower2/><div><b>15 gül çeşidi</b><span>Hər məhsulun öz fotosu və qiyməti</span></div></article><article><Sparkles/><div><b>Fərdi seçim</b><span>Sayını özün müəyyən et</span></div></article><article><CalendarDays/><div><b>Özəl günlər</b><span>Vacib tarixləri yadda saxla</span></div></article></section>
    <section className="home-grid"><div className="section-intro"><p className="eyebrow">NECƏ İŞLƏYİR</p><h2>Hədiyyəni sadələşdirən<br/><em>üç addım.</em></h2></div><div className="steps"><article><b>01</b><h3>Seç</h3><p>Kataloqdan sevdiyin gülləri və sayını seç.</p></article><article><b>02</b><h3>Yarat</h3><p>Səbətdə öz kompozisiyanı formalaşdır.</p></article><article><b>03</b><h3>Planla</h3><p>Özəl günləri yadda saxla, vaxtında xatırla.</p></article></div></section>
    <section className="spotlight"><div className="spotlight-images">{featured.map((flower, index) => <img className={`spotlight-${index}`} key={flower.id} src={flower.image} alt={flower.name} loading="lazy" />)}</div><div><p className="eyebrow">ƏHVALA GÖRƏ SEÇİM</p><h2>Hansı əhvalı<br/><em>göndərirsən?</em></h2><p>Romantik, minimal və ya parlaq — istədiyin hissdən başla, kataloq səninlə dəyişsin.</p><button className="inline-link" onClick={() => go("catalog")}>Əhvala görə kəşf et <ArrowRight size={17} /></button></div></section>
    <section className="editorial-split"><div className="editorial-copy"><p className="eyebrow">TƏDBİRLƏR ÜÇÜN</p><h2>Bir məkanın<br/><em>öz ritmi.</em></h2><p>Florè komandası toy, yubiley, korporativ görüş və xüsusi günlər üçün çiçək dekorasiyası planlayır.</p><button className="inline-link" onClick={() => go("services")}>Xidmətlərə bax <ArrowRight size={17}/></button></div><img src="/images/decor/floral-arch.png" alt="Tədbir üçün floral arka" loading="lazy"/></section>
    <section className="gallery-preview"><div><p className="eyebrow">DEKOR ARXİVİ</p><h2>Hər detal<br/><em>bir xatirədir.</em></h2><button className="inline-link" onClick={() => go("decor")}>Qalereyanı aç <ArrowRight size={17}/></button></div><div className="preview-images"><img src="/images/decor/wedding-table.png" alt="Toy masası dekorasiyası" loading="lazy"/><img src="/images/decor/garden-ceremony.png" alt="Açıq hava çiçək dekorasiyası" loading="lazy"/></div></section>
    <section className="assistant-banner"><div><p className="eyebrow">FLORÈ KÖMƏKÇİSİ</p><h2>Qərarsız qalmısansa,<br/><em>birlikdə seçək.</em></h2><p>Büdcəni və hədiyyənin səbəbini yaz. Köməkçi yalnız kataloqumuzdakı güllərlə real məbləğ hesablayır.</p></div><button className="round-cta" onClick={() => go("assistant")}><MessageCircle size={25}/><span>Seçimə başla</span></button></section>
  </>;
}

function Catalog({ cart, change, favorites, toggleFavorite, go }: { cart: CartItem[]; change: (flower: Flower, delta: number) => void; favorites: number[]; toggleFavorite: (id: number) => void; go: (view: View) => void }) {
  const [query, setQuery] = useState(""); const [mood, setMood] = useState<Mood | "Hamısı">("Hamısı");
  const allFlowers = useAllFlowers();
  const display = allFlowers.filter((flower) => flower.name.toLocaleLowerCase("az").includes(query.toLocaleLowerCase("az")) && (mood === "Hamısı" || flower.moods.includes(mood)));
  return <section className="catalog-page"><div className="catalog-head"><div><p className="eyebrow">FƏRDİ GÜL KATALOQU</p><h1>Öz seçimini<br/><em>yarat.</em></h1></div><p>Hər gül bir ədəd üçün qiymətləndirilir. Miqdarını sərbəst müəyyən et, cəm avtomatik hesablanacaq.</p></div><div className="catalog-tools"><label className="search"><Search size={18}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Gül axtar" aria-label="Gül axtar" /></label><div className="mood-row">{["Hamısı", ...moods].map((item) => <button key={item} className={mood === item ? "selected" : ""} onClick={() => setMood(item as Mood | "Hamısı")}>{item}</button>)}</div></div><div className="catalog-layout"><div className="product-grid">{display.map((flower) => <FlowerCard key={flower.id} flower={flower} quantity={cart.find((item) => item.id === flower.id)?.quantity ?? 0} favorite={favorites.includes(flower.id)} change={change} toggleFavorite={toggleFavorite} />)}{!display.length && <div className="no-results"><Search size={25}/><h2>Nəticə tapılmadı</h2><p>Axtarışı və ya əhval filtrini dəyişin.</p></div>}</div><aside className="catalog-note"><Sparkles size={21}/><h2>Büdcən var?</h2><p>Ağıllı büdcə seçimi kataloqdakı qiymətlərə əsasən seçim təklif edir.</p><button className="inline-link" onClick={() => go("assistant")}>Köməkçi ilə seç <ArrowRight size={16}/></button></aside></div></section>;
}

function FlowerCard({ flower, quantity, favorite, change, toggleFavorite }: { flower: Flower; quantity: number; favorite: boolean; change: (flower: Flower, delta: number) => void; toggleFavorite: (id: number) => void }) {
  return <article className="flower-card"><div className="product-image"><img src={flower.image} alt={flower.name} loading="lazy"/><button className={favorite ? "heart active" : "heart"} onClick={() => toggleFavorite(flower.id)} aria-label={favorite ? `${flower.name} sevimlilərdən çıxar` : `${flower.name} sevimlilərə əlavə et`}><Heart size={18} fill={favorite ? "currentColor" : "none"}/></button>{flower.palette && <span>{flower.palette}</span>}</div><div className="product-detail"><div><h2>{flower.name}</h2><StoreLabel id={flower.id}/><p>{price(flower.price)} <span>/ ədəd</span></p></div><div className="counter"><button onClick={() => change(flower, -1)} aria-label={`${flower.name} sayını azalt`}><Minus size={15}/></button><b>{quantity}</b><button onClick={() => change(flower, 1)} aria-label={`${flower.name} səbətə əlavə et`}><Plus size={16}/></button></div></div>{flower.story && <p className="flower-story">{flower.story}</p>}</article>;
}

function Services({ go }: { go: (view: View) => void }) {
  const services = [
    ["01", "Toy və nişan", "Məkanın ritminə uyğun, mərasimdən masalara qədər bütöv çiçək dili."],
    ["02", "Ad günü və yubiley", "Şəxsi üslubu önə çıxaran işıqlı, intim və ya cəsarətli kompozisiyalar."],
    ["03", "Korporativ tədbirlər", "Brend atmosferinə uyğun qarşılama, səhnə və masa dekorasiyası."],
    ["04", "Fotozona və arka", "Kadrda təmiz görünən, məkanda isə heykəltəraşlıq hissi yaradan çiçək quruluşları."],
    ["05", "Masa və məkan", "Kiçik toxunuşdan çoxqatlı tədbir səhnəsinə qədər balanslı dekor həlli."],
    ["06", "Avtomobil dekorasiyası", "Mərasim üçün zərif, təhlükəsiz və məkanla ahəngli çiçək aksenti."],
    ["07", "Uşaq və yeni il", "Temaya uyğun rənglər, yüngül teksturalar və foto üçün düşünülmüş nöqtələr."],
    ["08", "Sərgi və açılış", "İlk təəssüratı formalaşdıran giriş, vitrin və məhsul zonası dekoru."],
  ];
  return <section className="services-page"><div className="services-hero"><div><p className="eyebrow">FLORÈ TƏDBİR STUDİYASI</p><h1>Məkanlara<br/><em>çiçək dili veririk.</em></h1><p>Tədbirin miqyasından əvvəl onun hissini dinləyirik. Sonra materialı, rəngi, işığı və axını birlikdə qururuq.</p><button className="primary" onClick={() => go("decor")}>Dekor arxivinə bax <ArrowRight size={17}/></button></div><img src="/images/decor/wedding-table.png" alt="Çiçəklərlə bəzədilmiş toy masası"/></div><div className="service-ledger"><div className="ledger-head"><p className="eyebrow">NƏ HAZIRLAYIRIQ</p><p>İlkin qısa izahdan quraşdırmaya qədər bir əlaqə nöqtəsi ilə işləyirik.</p></div>{services.map(([number, title, text]) => <article key={number}><b>{number}</b><h2>{title}</h2><p>{text}</p><button onClick={() => go("decor")} aria-label={`${title} üçün sorğu göndər`}><ArrowRight size={18}/></button></article>)}</div><div className="service-cta"><Flower2 size={30}/><div><p className="eyebrow">TƏDBİR SORĞUSU</p><h2>İdeyanı bir neçə cümlə ilə paylaş.</h2><p>Tarix, məkan və təxmini büdcəni qeyd et. Sorğu qeydə alınır, yekun qiymət isə yalnız əməkdaşın təsdiqindən sonra formalaşır.</p></div><button className="primary" onClick={() => go("decor")}>Sorğuya keç <ArrowRight size={17}/></button></div></section>;
}

const decorItems = [
  { id: "wedding", title: "Süfrə üzərində bahar", category: "Toy dekorasiyaları", tags: ["Toy dekorasiyaları", "Tədbir məkanı bəzəkləri"], image: "/images/decor/wedding-table.png", alt: "Açıq tonlarda toy masası dekorasiyası" },
  { id: "arch", title: "Bordo çiçək arkası", category: "Çiçək arkaları", tags: ["Çiçək arkaları", "Fotozonalar"], image: "/images/decor/floral-arch.png", alt: "Bordo və çəhrayı çiçəklərlə dekorativ arka" },
  { id: "table", title: "Şam işığında masa", category: "Masa dekorasiyaları", tags: ["Masa dekorasiyaları", "Tədbir məkanı bəzəkləri"], image: "/images/decor/table-setting.png", alt: "Şam işığında çiçəkli masa dekorasiyası" },
  { id: "garden", title: "Açıq hava mərasimi", category: "Açıq hava tədbirləri", tags: ["Açıq hava tədbirləri", "Asma çiçək dekorları"], image: "/images/decor/garden-ceremony.png", alt: "Açıq havada asma çiçək dekorasiyası" },
  { id: "car", title: "Mərasim avtomobili", category: "Avtomobil bəzəkləri", tags: ["Avtomobil bəzəkləri"], image: "/images/decor/car-florals.png", alt: "Çiçək aksentli mərasim avtomobili" },
];

function DecorGallery() {
  const categories = ["Hamısı", "Toy dekorasiyaları", "Çiçək arkaları", "Masa dekorasiyaları", "Avtomobil bəzəkləri", "Fotozonalar", "Tədbir məkanı bəzəkləri", "Asma çiçək dekorları", "Açıq hava tədbirləri"];
  const [category, setCategory] = useState("Hamısı"); const [active, setActive] = useState<typeof decorItems[number] | null>(null); const [selected, setSelected] = useState<string[]>([]); const [message, setMessage] = useState("");
  const shown = category === "Hamısı" ? decorItems : decorItems.filter((item) => item.tags.includes(category));
  const toggleSelection = (id: string) => setSelected((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id]);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget).entries()); setMessage(""); try { const result = await api<{ id: number }>("/decor-inquiries", { method: "POST", body: { ...values, image_keys: selected } }); setMessage(`Sorğu #${result.id} qeydə alındı. Komanda sizinlə əlaqə saxlayaraq uyğunluğu dəqiqləşdirəcək.`); event.currentTarget.reset(); setSelected([]); } catch (error) { setMessage(error instanceof Error ? error.message : "Sorğu qeydə alınmadı."); } };
  return <section className="decor-page"><div className="decor-head"><p className="eyebrow">FLORÈ DEKOR ARXİVİ</p><h1>Çiçək, məkan<br/><em>və işıq.</em></h1><p>Seçilmiş dekor nümunələri. Bir və ya bir neçə işi sorğunuza əlavə edib istiqamət kimi göndərə bilərsiniz.</p></div><div className="filter-row" aria-label="Dekor kateqoriyaları">{categories.map((item) => <button key={item} className={category === item ? "selected" : ""} onClick={() => setCategory(item)}>{item}</button>)}</div><div className="masonry-grid">{shown.map((item) => <article className={`decor-tile ${item.id}`} key={item.id}><button className="decor-photo" onClick={() => setActive(item)}><img src={item.image} alt={item.alt} loading="lazy"/><span>Yaxından bax <ArrowRight size={16}/></span></button><div><p>{item.category}</p><h2>{item.title}</h2><label><input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggleSelection(item.id)}/> Sorğuya əlavə et</label></div></article>)}</div>{!shown.length && <div className="empty-state"><Flower2 size={30}/><h2>Bu kateqoriya üzrə arxiv yenilənir</h2><p>Başqa nümunəyə baxın və ya sorğuda istədiyiniz konsepti qeyd edin.</p></div>}<section className="decor-inquiry"><div><p className="eyebrow">DEKOR SORĞUSU</p><h2>Gəlin ilk<br/><em>qeydləri toplayaq.</em></h2><p>Bu forma sifariş sorğusudur, ödəniş və rezervasiya yaratmır. Qeyd etdiyiniz vizuallar brief üçün komanda ilə paylaşılır.</p>{selected.length ? <div className="selected-count"><Check size={15}/>{selected.length} vizual əlavə olunub</div> : null}</div><form onSubmit={submit}><label>Ad, soyad<input name="full_name" required minLength={2} placeholder="Adınız və soyadınız"/></label><label>Əlaqə nömrəsi<input name="phone" required type="tel" minLength={5} placeholder="+994 50 000 00 00"/></label><div className="form-two"><label>Tədbir növü<select name="event_type" required defaultValue=""><option value="" disabled>Seçin</option><option>Toy və nişan</option><option>Ad günü və yubiley</option><option>Korporativ tədbir</option><option>Fotozona</option><option>Digər</option></select></label><label>Tarix<input name="event_date" type="date"/></label></div><label>Məkan<input name="venue" placeholder="Məkan və ya rayon"/></label><div className="form-two"><label>Təxmini büdcə<select name="budget" defaultValue=""><option value="">Hələ dəqiqləşməyib</option><option>500 AZN-dək</option><option>500–1500 AZN</option><option>1500–3000 AZN</option><option>3000 AZN-dən çox</option></select></label><label>Dekor növü<input name="decor_type" placeholder="Məsələn: masa və arka"/></label></div><label>Əlavə qeydlər<textarea name="note" maxLength={800} placeholder="Rəng, üslub və ya istədiyiniz detalları yazın"/></label><button className="primary">Sorğunu göndər <Send size={16}/></button>{message && <p className="form-message" role="status">{message}</p>}</form></section>{active && <div className="lightbox" role="dialog" aria-modal="true" aria-label={active.title}><button className="lightbox-backdrop" onClick={() => setActive(null)} aria-label="Qalereyanı bağla"/><div className="lightbox-card"><img src={active.image} alt={active.alt}/><div><p className="eyebrow">{active.category}</p><h2>{active.title}</h2><button className="quiet-button" onClick={() => { toggleSelection(active.id); setActive(null); }}>{selected.includes(active.id) ? "Sorğudan çıxar" : "Sorğuya əlavə et"} <ArrowRight size={17}/></button></div><button className="lightbox-close" onClick={() => setActive(null)} aria-label="Bağla"><X/></button></div></div>}</section>;
}

function Delivery({ go }: { go: (view: View) => void }) {
  const [zone, setZone] = useState<DeliveryZone>("central"); const [amount, setAmount] = useState(50);
  const fee = zone === "central" ? amount >= 100 ? 0 : 10 : 25;
  return <section className="delivery-page"><div className="delivery-hero"><div><p className="eyebrow">ÇATDIRILMA VƏ ÖDƏNİŞ</p><h1>Yolu da<br/><em>aydın saxlayırıq.</em></h1><p>Qiymət seçdiyiniz güllər və çatdırılma zonasına əsasən serverdə yenidən hesablanır. Ödəniş və kuryer göndərişi bu mərhələdə avtomatik aktivləşmir.</p><button className="primary" onClick={() => go("catalog")}>Gülləri seç <ArrowRight size={17}/></button></div><div className="delivery-art"><Truck size={38}/><p>Şəhər içi</p><b>10:00 — 19:00</b><span>Vaxt aralığı ilkin sorğudur</span></div></div><div className="delivery-rules"><article><span>01</span><h2>Mərkəzi Bakı rayonları</h2><b>100 AZN-dən yuxarı — pulsuz</b><p>100 AZN-dən aşağı məbləğlər üçün çatdırılma haqqı 10 AZN-dir.</p></article><article><span>02</span><h2>Bakı ətrafı ərazilər</h2><b>25 AZN</b><p>Abşeron, Sumqayıt və Xırdalan üçün sabit çatdırılma haqqı tətbiq edilir.</p></article><article><span>03</span><h2>Yekun təsdiq</h2><b>Əməkdaşla dəqiqləşir</b><p>Tarix, vaxt, ünvan və mövcudluq sorğu göndərildikdən sonra dəqiqləşdirilir.</p></article></div><section className="delivery-calculator"><div><p className="eyebrow">ÇATDIRILMA KALKULYATORU</p><h2>İlkin məbləği<br/><em>yoxla.</em></h2><p>Bu kalkulyator yalnız çatdırılma haqqını göstərir. Gül seçimi və status endirimi checkout-da server tərəfindən hesablanır.</p></div><div className="calculator-card"><label>Gül seçimlərinin cəmi<input type="number" min="0" value={amount} onChange={(event) => setAmount(Math.max(0, Number(event.target.value) || 0))}/><span>AZN</span></label><label>Çatdırılma zonası<select value={zone} onChange={(event) => setZone(event.target.value as DeliveryZone)}><option value="central">Mərkəzi Bakı rayonları</option><option value="outer">Bakı ətrafı, Abşeron, Sumqayıt, Xırdalan</option></select></label><div><span>Çatdırılma haqqı</span><b>{fee === 0 ? "Pulsuz" : `${fee} AZN`}</b></div><small>{zone === "central" && amount >= 100 ? "100 AZN həddinə çatdığınız üçün çatdırılma pulsuzdur." : "Yekun məbləğ sifariş xülasəsində yenidən yoxlanacaq."}</small></div></section><section className="faq"><p className="eyebrow">TEZ-TEZ VERİLƏN SUALLAR</p><div><details open><summary>Çatdırılma vaxtını seçə bilərəm?</summary><p>Bəli, checkout-da uyğun vaxt aralığını sorğu kimi seçə bilərsiniz. Bu seçim kuryer rezervasiyası deyil; yekun uyğunluq komanda tərəfindən təsdiqlənir.</p></details><details><summary>Onlayn ödəniş edə bilərəm?</summary><p>Hazırda inteqrasiya aktiv deyil. Saytda yalnız çatdırılmada nağd və ya kartla ödəniş seçimi göstərilir.</p></details><details><summary>Sifarişimi necə izləyəcəyəm?</summary><p>Hesabınıza bağlı sorğular “Sifarişlər” bölməsində görünəcək. Canlı kuryer izləməsi hələ təqdim edilmir.</p></details></div></section></section>;
}

function Assistant({ addSelection, go }: { addSelection: (selection: CartItem[]) => void; go: (view: View) => void }) {
  const [budget, setBudget] = useState(40); const [mood, setMood] = useState<Mood | "">(""); const [message, setMessage] = useState(""); const [messages, setMessages] = useState<ChatMessage[]>([{ from: "assistant", text: "Salam, mən Florè Assistantam. Büdcənizi və hədiyyənin əhvalını yazın, kataloqdan uyğun seçim hesablayaq." }]);
  const [serverSelection, setServerSelection] = useState<CartItem[] | null>(null); const [serverNote, setServerNote] = useState("");
  const localSuggestion = useMemo(() => makeSuggestion(budget, mood || undefined), [budget, mood]); const suggestion = serverSelection ?? localSuggestion; const total = suggestion.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const send = async (event: FormEvent) => {
    event.preventDefault(); if (!message.trim()) return;
    const typed = message.trim(); const found = Number(typed.match(/\d+/)?.[0]); const nextBudget = Math.min(500, Math.max(4, found || budget));
    setBudget(nextBudget); setMessage(""); setServerSelection(null); setServerNote("Kataloq qaydaları yoxlanılır…"); setMessages((items) => [...items, { from: "user", text: typed }]);
    try {
      const result = await api<{ disclaimer: string; total_minor: number; items: { id: number; quantity: number }[] }>("/assistant/recommend", { method: "POST", body: { budget: nextBudget, mood: mood || null, message: typed } });
      const selection = result.items.flatMap((choice) => { const flower = flowers.find((item) => item.id === choice.id); return flower ? [{ ...flower, quantity: choice.quantity }] : []; });
      setServerSelection(selection); setServerNote(result.disclaimer); setMessages((items) => [...items, { from: "assistant", text: `${nextBudget} AZN büdcə üçün kataloqdan hesablanmış seçim hazırdır.` }]);
    } catch (error) {
      const text = error instanceof Error ? error.message : "Köməkçi cavab vermədi.";
      setServerNote(`Server cavabı alınmadı: ${text}`); setMessages((items) => [...items, { from: "assistant", text: "Server əlçatan deyil. Aşağıdakı seçim yalnız lokal kataloq hesablamasıdır." }]);
    }
  };
  return <section className="assistant-page"><div className="assistant-intro"><p className="eyebrow">FLORÈ KÖMƏKÇİSİ</p><h1>Hədiyyə seçmək<br/><em>daha rahat.</em></h1><p>Bu versiya kataloq qaydaları və dəqiq qiymətlərlə işləyir. Xarici generativ AI xidməti konfiqurasiya edilməyib.</p><div className="prompt-chips"><button onClick={() => setMessage("Anama 40 manatlıq zərif güllər seç")}>Anama 40 AZN-lik zərif seçim</button><button onClick={() => setMessage("25 AZN büdcəm var")}>25 AZN büdcəm var</button><button onClick={() => setMood("Romantik")}>Romantik seçim</button></div></div><div className="assistant-workspace"><section className="chat-panel"><div className="chat-head"><span><Sparkles size={17}/> Florè Assistant</span><small>Kataloq köməkçisi</small></div><div className="messages">{messages.map((item, index) => <p className={item.from} key={index}>{item.text}</p>)}</div><form onSubmit={send}><input value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Məsələn: 30 AZN-lik pastel seçim"/><button aria-label="Mesajı göndər"><ArrowRight size={18}/></button></form></section><section className="recommendation"><div className="builder-controls"><label>Büdcə <input type="number" min="4" max="500" value={budget} onChange={(event) => { setBudget(Number(event.target.value) || 0); setServerSelection(null); }}/><span>AZN</span></label><select value={mood} onChange={(event) => { setMood(event.target.value as Mood | ""); setServerSelection(null); }} aria-label="Əhval seçin"><option value="">İstənilən əhval</option>{moods.map((item) => <option key={item}>{item}</option>)}</select></div><p className="eyebrow">SƏNİN ÜÇÜN SEÇDİK</p>{suggestion.length ? <><div className="assistant-products">{suggestion.map((item) => <div key={item.id}><img src={item.image} alt={item.name}/><span><b>{item.quantity}× {item.name}</b><small>{price(item.quantity * item.price)}</small></span></div>)}</div><div className="recommendation-total"><span>Cəmi</span><b>{price(total)}</b></div><button className="primary" onClick={() => addSelection(suggestion)}>Bu seçimi səbətə əlavə et <ArrowRight size={17}/></button></> : <div className="empty-state">Bu büdcə ilə uyğun seçim tapılmadı.</div>}{serverNote && <p className="assistant-note">{serverNote}</p>}<button className="quiet-button center" onClick={() => go("catalog")}>Kataloqa bax</button></section></div></section>;
}

function Planner({ occasions, setOccasions, go, user }: { occasions: Occasion[]; setOccasions: (items: Occasion[]) => void; go: (view: View) => void; user: User | null }) {
  const [form, setForm] = useState({ title: "Ad günü", person: "", date: "", reminder: "3 gün əvvəl" }); const [message, setMessage] = useState("");
  const token = localStorage.getItem("token") || undefined;
  useEffect(() => {
    if (!user) return;
    api<{ id: number; title: string; recipient_name: string; event_date: string; reminder: string }[]>("/occasions", { token })
      .then((saved) => setOccasions(saved.map((item) => ({ id: item.id, title: item.title, person: item.recipient_name, date: item.event_date.slice(0, 10), reminder: item.reminder }))))
      .catch(() => setMessage("Planlar yüklənmədi. Server bağlantısını yoxlayın."));
  }, [user, token, setOccasions]);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (!form.person || !form.date) return; setMessage("");
    if (!user) { setOccasions([...occasions, { ...form, id: Date.now() }]); setForm({ title: "Ad günü", person: "", date: "", reminder: "3 gün əvvəl" }); return; }
    try {
      const saved = await api<{ id: number; title: string; recipient_name: string; event_date: string; reminder: string }>("/occasions", { method: "POST", token, body: { title: form.title, recipient_name: form.person, event_date: `${form.date}T00:00:00`, reminder: form.reminder } });
      setOccasions([...occasions, { id: saved.id, title: saved.title, person: saved.recipient_name, date: saved.event_date.slice(0, 10), reminder: saved.reminder }]); setForm({ title: "Ad günü", person: "", date: "", reminder: "3 gün əvvəl" });
    } catch (error) { setMessage(error instanceof Error ? error.message : "Tarix yadda saxlanmadı."); }
  };
  const remove = async (occasion: Occasion) => {
    setMessage("");
    if (user) { try { await api<void>(`/occasions/${occasion.id}`, { method: "DELETE", token }); } catch (error) { setMessage(error instanceof Error ? error.message : "Tarix silinmədi."); return; } }
    setOccasions(occasions.filter((item) => item.id !== occasion.id));
  };
  return <section className="planner-page"><div className="planner-intro"><p className="eyebrow">ÖZƏL GÜNLƏR</p><h1>Heç bir tarixi<br/><em>unutma.</em></h1><p>{user ? "Planların hesabına bağlı saxlanılır. E-poçt və ya SMS xatırlatmaları hələ konfiqurasiya edilməyib." : "Qonaq rejimində planlar yalnız bu brauzerdə saxlanır. Hesabınla daxil olduqda onlar hesabında qorunur."}</p></div><div className="planner-layout"><form className="occasion-form" onSubmit={submit}><h2>Yeni tarix əlavə et</h2><label>Hadisə<select value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })}>{["Ad günü", "İldönümü", "Sevgililər günü", "Analar günü", "Müəllimlər günü", "Özəl tarix"].map((item) => <option key={item}>{item}</option>)}</select></label><label>Alıcı<input required value={form.person} onChange={(event) => setForm({ ...form, person: event.target.value })} placeholder="Məsələn: Aysel"/></label><label>Tarix<input required type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })}/></label><label>Xatırlatma<select value={form.reminder} onChange={(event) => setForm({ ...form, reminder: event.target.value })}><option>7 gün əvvəl</option><option>3 gün əvvəl</option><option>1 gün əvvəl</option><option>Yalnız həmin gün</option></select></label><button className="primary">Tarixi yadda saxla <CalendarDays size={17}/></button>{message && <p className="planner-message" role="alert">{message}</p>}</form><div className="occasion-list"><div className="list-title"><div><p className="eyebrow">QARŞIDAN GƏLƏN</p><h2>Planların</h2></div><span>{occasions.length} tarix</span></div>{occasions.length ? [...occasions].sort((a, b) => a.date.localeCompare(b.date)).map((occasion) => <article key={occasion.id}><div className="date-pill"><b>{new Date(`${occasion.date}T00:00:00`).getDate()}</b><span>{azMonth(occasion.date)}</span></div><div><h3>{occasion.title}</h3><p>{occasion.person} · {occasion.reminder}</p></div><button onClick={() => remove(occasion)} aria-label="Tarixi sil"><Trash2 size={17}/></button></article>) : <div className="planner-empty"><CalendarDays size={29}/><h3>Hələ plan yoxdur</h3><p>Önəmli bir tarixi əlavə et, vaxtında seçim etməyi unutma.</p><button className="quiet-button" onClick={() => go("catalog")}>Güllərə bax</button></div>}</div></div></section>;
}

function Favorites({ favorites, change, toggleFavorite, go }: { favorites: number[]; change: (flower: Flower, delta: number) => void; toggleFavorite: (id: number) => void; go: (view: View) => void }) {
  const allFlowers = useAllFlowers(); const selected = allFlowers.filter((flower) => favorites.includes(flower.id)); return <section className="favorites-page"><p className="eyebrow">SEVİMLİ GÜLLƏRİN</p><h1>Saxladığın<br/><em>seçimlər.</em></h1>{selected.length ? <div className="product-grid favorite-grid">{selected.map((flower) => <FlowerCard key={flower.id} flower={flower} quantity={0} favorite change={change} toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state large"><Heart size={30}/><h2>Hələ sevimli gülün yoxdur</h2><p>Kataloqda ürək işarəsi ilə gülləri saxla.</p><button className="primary" onClick={() => go("catalog")}>Kataloqa keç <ArrowRight size={17}/></button></div>}</section>;
}

function LoyaltyPage({ user, openAuth }: { user: User | null; openAuth: () => void }) {
  const [loyalty, setLoyalty] = useState<Loyalty | null>(null); const [state, setState] = useState<"loading" | "ready" | "error">(user ? "loading" : "ready");
  useEffect(() => {
    if (!user) { setLoyalty(null); setState("ready"); return; }
    api<Loyalty>("/loyalty/me", { token: localStorage.getItem("token") || undefined })
      .then((result) => { setLoyalty(result); setState("ready"); })
      .catch(() => setState("error"));
  }, [user]);
  const levels = [{ name: "SILVER", amount: "Qeydiyyatdan sonra", discount: "2%" }, { name: "GOLD", amount: "300 AZN-dən çox", discount: "5%" }, { name: "PLATINUM", amount: "650 AZN-dən çox", discount: "10%" }, { name: "DIAMOND", amount: "1000 AZN-dən çox", discount: "15%" }];
  return <section className="loyalty-page"><div className="loyalty-hero"><div><p className="eyebrow">FLORÈ STATUS</p><h1>Seçiminə dəyər<br/><em>qatan status.</em></h1><p>Endirim yalnız gül seçimlərinə tətbiq edilir; çatdırılma haqqına şamil edilmir.</p>{!user && <button className="primary" onClick={openAuth}>Statusunu aktiv et <ArrowRight size={17}/></button>}</div><aside className="loyalty-card">{state === "loading" ? <p>Hesab məlumatları yüklənir…</p> : state === "error" ? <><p className="eyebrow">MƏLUMAT ƏLÇATMAZDIR</p><h2>Statusu göstərmək üçün serverə qoşulmaq lazımdır.</h2></> : user && loyalty ? <><p className="eyebrow">AKTİV STATUS</p><h2>{loyalty.level}</h2><b>{loyalty.discount_percent}% endirim</b><p>{loyalty.next_level && loyalty.amount_to_next_minor !== null ? `${loyalty.next_level} üçün daha ${minorPrice(loyalty.amount_to_next_minor)} tamamlanmış seçim lazımdır.` : "Ən yüksək statusdasınız."}</p></> : <><p className="eyebrow">QONAQ REJİMİ</p><h2>Hesabınla daha yaxın.</h2><p>Qeydiyyatdan sonra SILVER statusu və 2% endirim aktivləşir.</p></>}</aside></div><div className="status-grid">{levels.map((level) => <article className={loyalty?.level === level.name ? "active" : ""} key={level.name}><span>{level.name}</span><b>{level.discount}</b><p>{level.amount}</p></article>)}</div>{user && loyalty?.history.length ? <section className="loyalty-history"><p className="eyebrow">STATUS TARİXÇƏSİ</p><h2>Hesab hərəkətləri</h2>{loyalty.history.map((event, index) => <div key={`${event.created_at}-${index}`}><span>{event.previous_level || "Yeni hesab"} <ArrowRight size={13}/> {event.new_level}</span><p>{event.reason}</p></div>)}</section> : null}</section>;
}

type AccountOrder = { id: number; status: string; total_minor: number; delivery_minor: number; created_at: string };
type Recipient = { id: number; name: string; phone: string | null; address: string | null; favorite_flowers: string | null };

function AccountPage({ user, openAuth, go }: { user: User | null; openAuth: () => void; go: (view: View) => void }) {
  const [tab, setTab] = useState<"orders" | "people" | "plans">("orders"); const [orders, setOrders] = useState<AccountOrder[]>([]); const [people, setPeople] = useState<Recipient[]>([]); const [message, setMessage] = useState("");
  const token = localStorage.getItem("token") || undefined;
  useEffect(() => { if (!user) return; Promise.all([api<AccountOrder[]>("/orders/me", { token }), api<Recipient[]>("/recipients", { token })]).then(([savedOrders, savedPeople]) => { setOrders(savedOrders); setPeople(savedPeople); }).catch(() => setMessage("Hesab məlumatları hazırda yüklənmədi.")); }, [user, token]);
  const addPerson = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget).entries()); setMessage(""); try { const saved = await api<Recipient>("/recipients", { method: "POST", token, body: data }); setPeople((items) => [saved, ...items]); event.currentTarget.reset(); } catch (error) { setMessage(error instanceof Error ? error.message : "Alıcı yadda saxlanmadı."); } };
  const removePerson = async (id: number) => { try { await api<void>(`/recipients/${id}`, { method: "DELETE", token }); setPeople((items) => items.filter((item) => item.id !== id)); } catch (error) { setMessage(error instanceof Error ? error.message : "Alıcı silinmədi."); } };
  if (!user) return <section className="account-page guest-account"><p className="eyebrow">FLORÈ HESAB</p><h1>Seçimlərin<br/><em>bir yerdə.</em></h1><p>Sifariş sorğularını, saxladığın alıcıları, özəl günləri və statusunu idarə etmək üçün hesabına daxil ol.</p><button className="primary" onClick={openAuth}>Daxil ol və ya qeydiyyatdan keç <ArrowRight size={17}/></button></section>;
  return <section className="account-page"><div className="account-hero"><div><p className="eyebrow">FLORÈ HESAB</p><h1>Salam,<br/><em>{user.full_name.split(" ")[0]}.</em></h1><p>Sənin üçün saxlanılan seçimlər, hədiyyə günləri və sifariş sorğuları.</p></div><div className="account-shortcuts"><button onClick={() => go("loyalty")}><span>Statusun</span><b>SILVER+</b><ArrowRight size={16}/></button><button onClick={() => go("favorites")}><span>Sevimlilər</span><b>Güllərə bax</b><ArrowRight size={16}/></button><button onClick={() => go("planner")}><span>Özəl günlər</span><b>Planla</b><ArrowRight size={16}/></button></div></div><div className="account-tabs"><button className={tab === "orders" ? "active" : ""} onClick={() => setTab("orders")}>Sifarişlər</button><button className={tab === "people" ? "active" : ""} onClick={() => setTab("people")}>Alıcılar</button><button className={tab === "plans" ? "active" : ""} onClick={() => setTab("plans")}>Abunəliklər</button></div>{tab === "orders" && <section className="account-panel"><div className="panel-title"><div><p className="eyebrow">SİFARİŞ SORĞULARI</p><h2>Gözləyən və keçmiş seçimlər</h2></div><button className="quiet-button" onClick={() => go("catalog")}>Yeni seçim <ArrowRight size={16}/></button></div>{orders.length ? <div className="order-list">{orders.map((order) => <article key={order.id}><span>#{order.id}</span><div><b>{order.status === "request" ? "Təsdiq gözləyir" : order.status === "confirmed" ? "Təsdiqləndi" : order.status === "completed" ? "Tamamlandı" : "Yeniləndi"}</b><small>{new Date(order.created_at).toLocaleDateString("az-AZ")}</small></div><strong>{minorPrice(order.total_minor)}</strong></article>)}</div> : <div className="account-empty"><ShoppingBag size={25}/><p>Hələ hesabına bağlı sifariş sorğusu yoxdur.</p></div>}</section>}{tab === "people" && <section className="account-panel people-panel"><div className="panel-title"><div><p className="eyebrow">SAXLANILMIŞ ALICILAR</p><h2>Növbəti hədiyyə üçün</h2></div></div><div className="people-grid"><form onSubmit={addPerson}><label>Ad, soyad<input name="name" required minLength={2} placeholder="Məsələn: Aysel Məmmədova"/></label><label>Telefon<input name="phone" type="tel" placeholder="+994 50 000 00 00"/></label><label>Ünvan<input name="address" placeholder="Rayon və ünvan"/></label><label>Sevdiyi güllər<input name="favorite_flowers" placeholder="Məsələn: pion, lalə"/></label><button className="primary">Alıcını yadda saxla <Check size={16}/></button></form><div className="people-list">{people.length ? people.map((person) => <article key={person.id}><div><b>{person.name}</b><p>{person.phone || "Telefon qeyd edilməyib"}</p>{person.favorite_flowers && <small>{person.favorite_flowers}</small>}</div><button onClick={() => removePerson(person.id)} aria-label={`${person.name} sil`}><Trash2 size={16}/></button></article>) : <div className="account-empty"><p>Hələ alıcı əlavə edilməyib.</p></div>}</div></div></section>}{tab === "plans" && <section className="account-panel subscription-panel"><p className="eyebrow">GÜL ABUNƏLİYİ</p><h2>Abunəlik üçün<br/><em>hazırlıq mərhələsi.</em></h2><p>Avtomatik təkrarlanan göndəriş və ödəniş hələ aktiv deyil. Bu funksiya yalnız etibarlı ödəniş provayderi və aydın istifadəçi icazəsi ilə açılacaq.</p><button className="quiet-button" onClick={() => go("planner")}>Özəl günlərə keç <ArrowRight size={16}/></button></section>}{message && <p className="account-message" role="alert">{message}</p>}</section>;
}

function Checkout({ cart, total, change, go, user, complete }: { cart: CartItem[]; total: number; change: (flower: Flower, delta: number) => void; go: (view: View) => void; user: User | null; complete: (order: Order) => void }) {
  const [note, setNote] = useState(""); const [cardStyle, setCardStyle] = useState("rose");
  const [zone, setZone] = useState<DeliveryZone>(""); const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteState, setQuoteState] = useState<"idle" | "loading" | "error">("idle"); const [message, setMessage] = useState(""); const [submitting, setSubmitting] = useState(false);
  const { token } = useAuth();
  const [retry, setRetry] = useState(0);
  const [invalid, setInvalid] = useState("");
  const lock = useRef(false);
  const items = useMemo(() => cart.map(({ id, quantity }) => ({ product_id: id, quantity })), [cart]);

  useEffect(() => {
    setQuote(null);
    setMessage("");
    if (!zone || !items.length) { setQuoteState("idle"); return; }
    let cancelled = false;
    setQuoteState("loading");
    api<Quote>("/pricing/quote", { method: "POST", token, body: { delivery_zone: zone, items } })
      .then((next) => { if (!cancelled) { setQuote(next); setQuoteState("idle"); } })
      .catch((error) => { if (!cancelled) { setQuote(null); setQuoteState("error"); setMessage((error instanceof Error && error.message) || "Qiyməti hesablamaq mümkün olmadı. Bağlantını yoxlayın."); } });
    return () => { cancelled = true; };
  }, [items, zone, token, retry]);

  if (!cart.length) return <section className="empty-page"><ShoppingBag size={31}/><h1>Səbətiniz boşdur.</h1><p>Əvvəlcə kompozisiyanız üçün gülləri seçin.</p><button className="primary" onClick={() => go("catalog")}>Gülləri kəşf et <ArrowRight size={17}/></button></section>;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (lock.current || quoteState === "loading") return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    const messages: Record<string, string> = {
      contact_name: "Ad və soyadınızı daxil edin.",
      phone: "Telefon nömrənizi daxil edin.",
      recipient_name: "Alıcının adını daxil edin.",
      address: "Çatdırılma ünvanını ətraflı yazın.",
      delivery_zone: "Çatdırılma ərazisini seçin.",
    };
    for (const name of Object.keys(messages)) {
      const field = form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
      const value = field.value.trim();
      if (!value || !field.validity.valid || (field instanceof HTMLInputElement && value.length < field.minLength)) {
        setMessage(messages[name]);
        setInvalid(name);
        field.focus();
        return;
      }
      values[name] = value;
    }
    if (!zone || !quote) { setRetry((n) => n + 1); return; }
    lock.current = true;
    setInvalid("");
    setSubmitting(true);
    setMessage("");
    try {
      const order = await api<Order>("/orders/request", { method: "POST", token, body: { contact_name: values.contact_name, phone: values.phone, recipient_name: values.recipient_name, address: values.address, delivery_zone: zone, delivery_date: values.delivery_date || null, delivery_slot: values.delivery_slot || null, note, card_style: cardStyle, items } });
      complete(order);
    } catch (error) {
      setMessage((error instanceof Error && error.message) || "Sifarişi təsdiqləmək mümkün olmadı. Bağlantını yoxlayın.");
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  };
  return <section className="checkout-page"><div className="checkout-title"><p className="eyebrow">SİFARİŞ SORĞUSU</p><h1>Son<br/><em>toxunuşlar.</em></h1><p className="checkout-lede">Məbləğ serverdə yenidən hesablanır. Ödəniş və çatdırılma avtomatik başladılmır.</p></div><form noValidate onSubmit={submit} className="checkout-grid" aria-busy={submitting}
      onChange={() => { if (invalid) { setInvalid(""); setMessage(""); } }}><div className="checkout-fields"><section><h2>1. Əlaqə məlumatları</h2><div className="two-input"><label>Ad, soyad<input name="contact_name" aria-invalid={invalid === "contact_name"} defaultValue={user?.full_name} maxLength={100} required minLength={2} placeholder="Adınız"/>{invalid === "contact_name" && <small role="alert" className="summary-error">{message}</small>}</label>
        <label>Telefon<input name="phone" aria-invalid={invalid === "phone"} defaultValue={user?.phone ?? ""} maxLength={30} required type="tel" minLength={5} placeholder="+994 50 000 00 00"/>{invalid === "phone" && <small role="alert" className="summary-error">{message}</small>}</label></div></section>
      <section><h2>2. Çatdırılma</h2><label>Alıcının adı<input name="recipient_name" aria-invalid={invalid === "recipient_name"} maxLength={100} required minLength={2} placeholder="Alıcının adı"/>{invalid === "recipient_name" && <small role="alert" className="summary-error">{message}</small>}</label>
        <label>Ünvan<input name="address" aria-invalid={invalid === "address"} defaultValue={user?.address ?? ""} maxLength={255} required minLength={5} placeholder="Rayon, küçə, bina və mənzil"/>{invalid === "address" && <small role="alert" className="summary-error">{message}</small>}</label>
        <label>Çatdırılma ərazisi<select name="delivery_zone" aria-invalid={invalid === "delivery_zone"} value={zone} onChange={(event) => setZone(event.target.value as DeliveryZone)} required><option value="">Ərazini seçin</option><option value="central">Mərkəzi Bakı rayonları</option><option value="outer">Bakı ətrafı, Abşeron, Sumqayıt, Xırdalan</option></select>{invalid === "delivery_zone" && <small role="alert" className="summary-error">{message}</small>}</label><div className="two-input"><label>Tarix<input name="delivery_date" type="date"/></label>
        <label>Vaxt aralığı<select name="delivery_slot" defaultValue=""><option value="">Dəqiqləşdiriləcək</option><option>10:00–13:00</option><option>13:00–16:00</option><option>16:00–19:00</option></select></label></div><div className="delivery-unavailable"><Clock3 size={18}/><span><b>Vaxt aralığı ilkin seçimdir.</b> Sorğu qeydə alınır, yekun uyğunluğu Florè komandası təsdiqləyir.</span></div></section>
      <section><h2>3. Təbrik kartı</h2><div className="card-styles">{([["rose", "Gül"], ["ivory", "Fil dişi"], ["night", "Gecə"]] as const).map(([style, label]) => <button className={cardStyle === style ? `note-card ${style} selected` : `note-card ${style}`} type="button" key={style} onClick={() => setCardStyle(style)} aria-pressed={cardStyle === style} aria-label={`${label} kart dizaynını seç`}><span>Florè</span><small>{label}</small></button>)}</div><label>Mesajın<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={180} placeholder="Qısa bir təbrik yazın"/></label></section></div>
    <aside className="order-summary"><p className="eyebrow">SİFARİŞ XÜLASƏSİ</p>{cart.map((item) => <div className="summary-item" key={item.id}><img src={item.image} alt={item.name}/><span><b>{item.name}</b><small>{price(item.price)} / ədəd</small></span><div className="summary-counter"><button type="button" disabled={submitting} onClick={() => change(item, -1)} aria-label={`${item.name} sayını azalt`}><Minus size={13}/></button><b>{item.quantity}</b><button type="button" disabled={submitting || item.quantity >= 99} onClick={() => change(item, 1)} aria-label={`${item.name} sayını artır`}><Plus size={13}/></button></div><strong>{price(item.price * item.quantity)}</strong></div>)}
      <div className="price-breakdown"><span><i>Aralıq cəm</i><b>{quote ? minorPrice(quote.subtotal_minor) : price(total)}</b></span><span><i>Çatdırılma</i><b>{quote ? minorPrice(quote.delivery_minor) : "Ərazi seçin"}</b></span>{quote?.discount_minor ? <span className="discount-line"><i>{quote.loyalty_label} endirimi ({quote.discount_percent}%)</i><b>−{minorPrice(quote.discount_minor)}</b></span> : null}</div><div className="summary-total"><span>Yekun</span><b>{quote ? minorPrice(quote.total_minor) : price(total)}</b></div>{quoteState === "loading" && <p className="summary-note">Server məbləği hesablayır…</p>}{!invalid && message && <p className="summary-error" role="alert">{message}</p>}<fieldset><legend>Ödəniş</legend><label><input type="radio" name="payment" defaultChecked/> Çatdırılmada nağd / kartla</label><p>Onlayn ödəniş hələ aktiv deyil.</p></fieldset>{quoteState === "error"
        ? <button type="button" className="primary" onClick={() => setRetry((n) => n + 1)}>Qiyməti yenidən hesabla</button>
        : <button type="submit" className="primary" disabled={quoteState === "loading" || submitting}>
          {submitting ? "Sorğu göndərilir…" : quoteState === "loading" ? "Hesablanır…" : <>Sifarişi təsdiqlə <ArrowRight size={17}/></>}
        </button>}<small>{user ? "Status endirimi yalnız serverdə təsdiqlənmiş hesaba tətbiq edilir." : "Qeydiyyatdan sonra SILVER statusu ilə 2% endirim aktiv olur."}</small></aside></form></section>;
}

function Cart({ drawer, close, cart, total, change, go }: { drawer: boolean; close: () => void; cart: CartItem[]; total: number; change: (flower: Flower, delta: number) => void; go: (view: View) => void }) {
  return <><button className={drawer ? "cart-overlay open" : "cart-overlay"} onClick={close} aria-label="Səbəti bağla"/><aside className={drawer ? "cart-drawer open" : "cart-drawer"} inert={!drawer} aria-label="Səbət"><button className="drawer-close" onClick={close} aria-label="Səbəti bağla"><X/></button><p className="eyebrow">SƏBƏTİN</p><h2>Seçimin</h2>{cart.length ? <><div className="drawer-list">{cart.map((item) => <article key={item.id}><img src={item.image} alt={item.name}/><div><h3>{item.name}</h3><p>{price(item.price)} / ədəd</p><div className="mini-counter"><button onClick={() => change(item, -1)} aria-label={`${item.name} sayını azalt`}><Minus size={13}/></button><b>{item.quantity}</b><button onClick={() => change(item, 1)} aria-label={`${item.name} sayını artır`}><Plus size={13}/></button></div></div><strong>{price(item.price * item.quantity)}</strong></article>)}</div><div className="drawer-total"><span>Cəmi</span><b>{price(total)}</b></div><button className="primary full" onClick={() => { close(); go("checkout"); }}>Sifarişi tamamla <ArrowRight size={17}/></button></> : <div className="drawer-empty"><ShoppingBag size={28}/><p>Səbətiniz hələ boşdur.</p></div>}</aside></>;
}

function Footer({ go, registerCompany }: { go: (view: View) => void; registerCompany: () => void }) { return <footer><div><button className="footer-brand" onClick={() => go("home")}>Florè</button><p>Gülləri öz zövqünlə seç, hadisəni öz dilinlə bəzə.</p></div><div><p className="footer-label">KƏŞF ET</p><button onClick={() => go("catalog")}>Güllər</button><button onClick={() => go("services")}>Xidmətlər</button><button onClick={() => go("decor")}>Dekor arxivi</button><button onClick={() => go("planner")}>Özəl günlər</button></div><div><p className="footer-label">MƏLUMAT</p><button onClick={() => go("delivery")}>Çatdırılma və ödəniş</button><button onClick={() => go("loyalty")}>Statuslar</button><button onClick={() => go("assistant")}>Süni intellekt köməkçisi</button><button onClick={registerCompany}>Şirkət kimi qoşul</button><p>Əlaqə və sosial hesablar biznes tərəfindən təsdiqləndikdə burada yerləşdiriləcək.</p></div><small>© {new Date().getFullYear()} Florè · Məxfilik və istifadə qaydaları konfiqurasiya mərhələsindədir.</small></footer>; }
