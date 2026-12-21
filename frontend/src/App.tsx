import { statusLabels } from "./orderStatus";
import { FormEvent, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Check, ChevronRight, Clock3, Flower2, Heart, Menu, MessageCircle, Minus, Moon, Plus, Search, ShoppingBag, Sparkles, Sun, Trash2, Truck, X } from "lucide-react";
import { flowers, moods, type Flower, type Mood } from "./data";
import { useFavorites } from "./favorites";
import { useLang } from "./i18n";
import { AuthModal, useAuth } from "./Auth";
import { api, ApiError, type User } from "./api";
import { calendarFile } from "./calendar";
import { applyLocale, counted, labelFor, type Locale } from "./locale";
import "./auth.css";
import "./locale.css";
import "./dashboards.css";
import { StoreLabel, useAllFlowers, refreshStores } from "./stores";
import "./stores.css";
import "./catalog.css";
import BouquetStudio from "./BouquetStudio";
import { selectionMatchesPlan, type BouquetPlan } from "./bouquet";
import { useBouquetDraft } from "./useBouquetDraft";
import { useShopCart } from "./useShopCart";
import { ContactPage, ContactLinks } from "./Contact";
import { GreetingCards } from "./GreetingCards";

type View = "studio" | "home" | "catalog" | "services" | "delivery" | "assistant" | "planner" | "favorites" | "loyalty" | "account" | "dashboard" | "checkout" | "company" | "contact";
type CartItem = Flower & { quantity: number };
type Occasion = { id: number; title: string; person: string; date: string; reminder: string };
type DeliveryZone = "" | "central" | "outer";
type Quote = { subtotal_minor: number; delivery_minor: number; discount_minor: number; total_minor: number; loyalty_label: string | null; discount_percent: number };
type Order = { id: number; status: string; total_minor: number };
type Loyalty = { level: string; discount_percent: number; completed_spend_minor: number; next_level: string | null; amount_to_next_minor: number | null; history: { previous_level: string | null; new_level: string; reason: string; created_at: string }[] };

const price = (value: number) => minorPrice(Math.round(value * 100));
const minorPrice = (value: number) => `${(value / 100).toFixed(2).replace(".00", "")} AZN`;
const storage = <T,>(key: string, fallback: T): T => {
  try { const saved = localStorage.getItem(key); return saved ? JSON.parse(saved) as T : fallback; } catch { return fallback; }
};
const validViews: View[] = ["studio", "home", "catalog", "services", "delivery", "assistant", "planner", "favorites", "loyalty", "account", "dashboard", "checkout", "company", "contact"];

function currentView(): View {
  const value = new URLSearchParams(window.location.search).get("view") as View | null;
  return value && validViews.includes(value) ? value : "home";
}

const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const CompanyDashboard = lazy(() => import("./pages/CompanyDashboard"));
const CompanyRegister = lazy(() => import("./pages/CompanyRegister"));
const UserDashboard = lazy(() => import("./pages/UserDashboard"));

export default function App() {
  const [view, setView] = useState<View>(currentView);
  const { cart, change, add, missing, discardMissing, clear } = useShopCart();
  const { plan, attached, savePlan, clearPlan, restoring, failed, retry } = useBouquetDraft();
  const { ids, toggle: toggleFavorite } = useFavorites();
  const favorites = Array.from(ids);
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState("");
  const { lang: locale, setLang: setLocale } = useLang();
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("flore-theme");
    return saved === "light" || saved === "dark" ? saved : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  });
  const [splash, setSplash] = useState(() => view === "home" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const { user, setSession, logout, authOpen, openAuth, closeAuth } = useAuth();

  const total = useMemo(() => cart.reduce((sum, item) => sum + item.price * item.quantity, 0), [cart]);
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    document.documentElement.lang = locale;
    const update = () => applyLocale(document.body, locale);
    update();
    if (locale === "az") return;
    const observer = new MutationObserver(update);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "aria-label", "title", "alt"] });
    return () => observer.disconnect();
  }, [locale]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = theme === "dark" ? "#181317" : "#f3f8ed";
    localStorage.setItem("flore-theme", theme);
  }, [theme]);
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2600); };
  const go = (next: View, tab?: "orders") => {
    const url = new URL(window.location.href);
    if (tab) url.searchParams.set("tab", tab);
    else url.searchParams.delete("tab");
    if (next === "home") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    url.hash = "";
    if (url.href !== window.location.href) window.history.pushState({ flore: true }, "", url);
    setView(next);
    setMenu(false);
    setDrawer(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("view") && currentView() === "home") {
      url.searchParams.delete("view");
      url.searchParams.delete("tab");
      window.history.replaceState(window.history.state, "", url);
    }
    const navigate = () => {
      setView(currentView());
      setDrawer(false);
      setMenu(false);
      closeAuth();
    };
    window.addEventListener("popstate", navigate);
    return () => window.removeEventListener("popstate", navigate);
  }, [closeAuth]);
  const addSelection = (selection: CartItem[]) => {
    if (selection.some(item => (cart.find(line => line.id === item.id)?.quantity || 0) + item.quantity > 99)) {
      notify("Hər gül növündən ən çox 99 ədəd seçə bilərsiniz."); return;
    }
    add(selection);
    notify("Seçim səbətə əlavə edildi.");
  };
  const registerCompany = () => go("company");
  const dismissSplash = () => setSplash(false);

  const panelFallback = <div className="empty-page" role="status">{labelFor("Yüklənir…", locale)}</div>;
  const accountRole = user?.role?.toLowerCase();
  useEffect(() => {
    if (!user?.is_admin && accountRole !== "admin" && accountRole !== "company") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("view") === "dashboard") return;
    url.searchParams.set("view", "dashboard");
    url.searchParams.delete("tab");
    window.history.replaceState(window.history.state, "", url);
    setView("dashboard");
  }, [accountRole, user?.is_admin]);
  if (user?.is_admin || accountRole === "admin") return <Suspense fallback={panelFallback}><div className="dash-scope"><PanelThemeToggle theme={theme} setTheme={setTheme} /><AdminDashboard /></div></Suspense>;
  if (accountRole === "company") return <Suspense fallback={panelFallback}><div className="dash-scope"><PanelThemeToggle theme={theme} setTheme={setTheme} /><CompanyDashboard /></div></Suspense>;
  if (view === "dashboard" && user) return <Suspense fallback={panelFallback}><div className="dash-scope"><UserDashboard onBack={() => go("home")} onCatalog={() => go("catalog")} onRecipients={() => go("account")} />{toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}</div></Suspense>;
  if (view === "company") return <Suspense fallback={panelFallback}><div className="dash-scope"><PanelThemeToggle theme={theme} setTheme={setTheme} /><CompanyRegister onBack={() => window.history.state?.flore ? window.history.back() : go("home")} /></div></Suspense>;

  return <div className="app-shell">
    {splash && <Splash dismiss={dismissSplash} />}
    <div className="announcement-bar"><span>Florè · Bakı</span><p>Bakının mərkəzində 100 AZN-dən başlayan sifarişlərə pulsuz çatdırılma</p><button onClick={() => go("catalog")}>Kataloqa keç <ArrowRight size={14}/></button></div>
    <Header registerCompany={registerCompany} view={view} go={go} count={count} menu={menu} setMenu={setMenu} openCart={() => setDrawer(true)} userName={user?.full_name} openAuth={openAuth} logout={logout} locale={locale} setLocale={setLocale} theme={theme} setTheme={setTheme} />
    <main>
      {view === "home" && <Home go={go} />}
      {view === "catalog" && <Catalog cart={cart} change={change} favorites={favorites} toggleFavorite={toggleFavorite} go={go} />}
      {view === "services" && <Services go={go} />}
      {view === "delivery" && <Delivery go={go} />}
      {view === "assistant" && <Assistant addSelection={addSelection} go={go} />}
      {view === "planner" && <Planner key={user?.id ?? "guest"} go={go} user={user} />}
      {view === "favorites" && <Favorites cart={cart} favorites={favorites} change={change} toggleFavorite={toggleFavorite} go={go} />}
      {view === "loyalty" && <LoyaltyPage user={user} openAuth={openAuth} />}
      {view === "account" && <AccountPage key={user?.id ?? "guest"} user={user} openAuth={openAuth} go={go} />}
      {view === "dashboard" && !user && <AccountPage key="guest" user={user} openAuth={openAuth} go={go} />}
      {view === "contact" && <ContactPage />}
      {missing > 0 && <p className="unavailable-items" role="status">
        Səbətdəki bəzi məhsullar yüklənmədi.
        <button onClick={() => refreshStores(true)}>Yenidən yoxla</button>
        <button onClick={discardMissing}>Yüklənməyənləri çıxar</button>
      </p>}
      {restoring && (view === "studio" || view === "checkout") && <section className="empty-page" role="status">
        {failed ? <><p>Buket planı yüklənmədi.</p>
          <button className="primary" onClick={retry}>Yenidən yoxla</button>
          <button className="quiet-button" onClick={clearPlan}>Plansız davam et</button></> : "Buket planı yüklənir…"}
      </section>}
      {view === "studio" && !missing && !restoring && <BouquetStudio cart={cart} change={change} plan={plan}
        setPlan={savePlan}
        backToCatalog={() => go("catalog")}
        addToOrder={value => { savePlan(value, true); go("checkout"); }} />}
      {view === "checkout" && !missing && !restoring && <Checkout plan={attached ? plan : null} detach={() => savePlan(plan)} cart={cart} total={total} change={change} go={go} user={user} complete={(order) => { clearPlan(); clear(); notify(`${labelFor("Sifariş qeydə alındı.", locale)} №${order.id}`); if (user) { go("dashboard", "orders"); } else go("home"); }} />}
    </main>
    {view === "catalog" && cart.length > 0 && !drawer && !menu && !authOpen && (
      <button type="button" className="catalog-checkout-float" onClick={() => go("checkout")}>
        <ShoppingBag size={19}/><span>Sifarişə keç</span>
        <b>{counted(count, locale, "flower")} · {minorPrice(Math.round(total * 100))}</b><ArrowRight size={17}/>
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
  const links: { label: string; value: View }[] = [{ label: "Güllər", value: "catalog" }, { label: "Xidmətlər", value: "services" }, { label: "Çatdırılma", value: "delivery" }];
  const secondary: { label: string; value: View }[] = [{ label: "Hesab", value: "account" }, { label: "Özəl günlər", value: "planner" }, { label: "Büdcə köməkçisi", value: "assistant" }, { label: "Statuslar", value: "loyalty" }, { label: "Sevimlilər", value: "favorites" }];
  if (userName) secondary.unshift({ label: "Profilim", value: "dashboard" });
  return <header className="site-header"><button className="brand" onClick={() => go("home")} aria-label="Florè ana səhifə">Florè</button><nav className="desktop-nav">{links.map((link) => <button className={view === link.value ? "active" : ""} key={link.value} onClick={() => go(link.value)}>{link.label}</button>)}</nav><div className="header-actions"><label className="locale-picker"><span className="sr-only">Dil</span><select aria-label="Dil seçin" value={locale} onChange={(event) => setLocale(event.target.value as Locale)}><option value="az">AZ</option><option value="ru">RU</option><option value="en">EN</option></select></label><button className="theme-toggle" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Açıq rejimə keç" : "Tünd rejimə keç"} aria-pressed={theme === "dark"} title={theme === "dark" ? "Açıq rejim" : "Tünd rejim"}>{theme === "dark" ? <Sun size={17}/> : <Moon size={17}/>}</button>{userName ? <button className="account-action" onClick={() => go("dashboard")} title="Hesab bölməsi">{userName.split(" ")[0]}</button> : <button className="account-action" onClick={openAuth}>Daxil ol</button>}<button className="text-action" onClick={() => go("favorites")} aria-label="Sevimlilər"><Heart size={18} /><span>Sevimlilər</span></button><button className="bag-button" onClick={openCart} aria-label="Səbəti aç"><ShoppingBag size={19} /><b>{count}</b></button><button className="menu-button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={menu ? "Menyunu bağla" : "Menyunu aç"}>{menu ? <X /> : <Menu />}</button></div><nav className={menu ? "mobile-nav open" : "mobile-nav"}>{[...links, ...secondary].map((link) => <button key={link.value} onClick={() => go(link.value)}>{link.label}<ChevronRight size={18} /></button>)}{!userName && <button onClick={registerCompany}>Şirkət kimi qeydiyyat<ChevronRight size={18} /></button>}{userName && <button onClick={logout}>Hesabdan çıx<ChevronRight size={18} /></button>}</nav></header>;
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

  return <button className={`splash${leaving ? " splash--leaving" : ""}`} onClick={() => dismissRef.current()} aria-label="Florè açılış ekranını ötür"><span className="splash-mark" aria-hidden="true"><i>✦</i><b>Florè</b><em/></span><span className="splash-skip">Davam etmək üçün toxunun</span></button>;
}

function Home({ go }: { go: (view: View) => void }) {
  const featured = [flowers[2], flowers[7], flowers[13]];
  return <>
    <section className="hero reference-hero"><div className="hero-copy"><p className="eyebrow">BAKI · ÇİÇƏK ATELYESİ</p><h1>Gülləri seçin,<br/><em>biz hazırlayaq.</em></h1><p className="hero-text">Buketiniz üçün gülləri və sayını seçin. Üslubu, qablaşdırmanı və çatdırılma vaxtını sifariş zamanı qeyd edin.</p><div className="hero-actions"><button className="primary" onClick={() => go("catalog")}>Kataloqa bax <ArrowRight size={18} /></button><button className="quiet-button" onClick={() => go("assistant")}><Sparkles size={17} />Büdcəyə görə seç</button></div></div><div className="hero-art"><img src={flowers[2].image} alt="Açıq çəhrayı pion" fetchPriority="high"/></div></section>
    <section className="value-strip"><article><Flower2/><div><b>Gül kataloqu</b><span>Hər gülün fotosu və qiyməti</span></div></article><article><Sparkles/><div><b>Fərdi buket</b><span>Üslub və qablaşdırma seçimi</span></div></article><article><CalendarDays/><div><b>Özəl günlər</b><span>Təqvimdə xatırlatma</span></div></article></section>
    <section className="home-grid"><div className="section-intro"><p className="eyebrow">NECƏ İŞLƏYİR</p><h2>Buket sifarişi<br/><em>üç addımda</em></h2></div><div className="steps"><article><b>01</b><h3>Gülləri seçin</h3><p>Gülün yanındakı + və − düymələri ilə sayını dəyişin.</p></article><article><b>02</b><h3>Buketi planlaşdırın</h3><p>Səbətdən buket studiyasına keçib forma və qablaşdırmanı seçin.</p></article><article><b>03</b><h3>Ünvanı qeyd edin</h3><p>Təbrikinizi yazın, ünvanı və sizə uyğun vaxtı bildirin.</p></article></div></section>
    <section className="spotlight"><div className="spotlight-images">{featured.map((flower, index) => <img className={`spotlight-${index}`} key={flower.id} src={flower.image} alt={flower.name} loading="lazy" />)}</div><div><p className="eyebrow">BUKETİN ÜSLUBU</p><h2>Bir üslub,<br/><em>fərqli güllər</em></h2><p>Kataloqda üslub seçin və ona uyğun gülləri müqayisə edin.</p><button className="inline-link" onClick={() => go("catalog")}>Üslublara bax <ArrowRight size={17} /></button></div></section>
    <section className="assistant-banner"><div><p className="eyebrow">BÜDCƏ KÖMƏKÇİSİ</p><h2>Büdcənizə uyğun<br/><em>gül seçimi</em></h2><p>Məbləği və üslubu seçin. Kataloq qiymətlərinə əsasən sizə uyğun gülləri və onların sayını təklif edəcəyik.</p></div><button className="round-cta" onClick={() => go("assistant")}><MessageCircle size={25}/><span>Təklif al</span></button></section>
  </>;
}


function searchable(text: string) {
  return text.trim().toLocaleLowerCase("az").replace(/ə/g, "e").replace(/ı/g, "i")
    .normalize("NFD").replace(/\p{M}/gu, "");
}

function Catalog({ cart, change, favorites, toggleFavorite, go }: { cart: CartItem[]; change: (flower: Flower, delta: number) => void; favorites: number[]; toggleFavorite: (id: number) => void; go: (view: View) => void }) {
  const [query, setQuery] = useState(""); const [mood, setMood] = useState<Mood | "Hamısı">("Hamısı");
  const allFlowers = useAllFlowers();
  const { flower: localizedName, lang } = useLang();
  const [sort, setSort] = useState("default");
  const search = searchable(query);
  const display = allFlowers.filter(flower =>
    (!search || [flower.name, localizedName(flower), flower.palette, labelFor(flower.palette, lang)].some(text => searchable(text).includes(search))) &&
    (mood === "Hamısı" || flower.moods.includes(mood)));
  if (sort !== "default") display.sort((a,b) => sort === "asc" ? a.price - b.price : b.price - a.price);
  return <section className="catalog-page"><div className="catalog-head"><div><p className="eyebrow">GÜL KATALOQU</p><h1>Buketiniz üçün<br/><em>güllər</em></h1></div><p>Qiymətlər bir gül üçün göstərilib. Sayı dəyişdikcə cəm yenilənir.</p></div><div className="catalog-tools"><label className="search"><Search size={18}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ad və ya rəng üzrə axtar" aria-label="Ad və ya rəng üzrə axtar" /></label><div className="mood-row">{["Hamısı", ...moods].map((item) => <button key={item} aria-pressed={mood === item} className={mood === item ? "selected" : ""} onClick={() => setMood(item as Mood | "Hamısı")}>{item}</button>)}</div></div><div className="catalog-results">
      <span role="status">{counted(display.length, lang, "product")}</span>
      <select value={sort} aria-label="Sıralama" onChange={event => setSort(event.target.value)}>
        <option value="default">Kataloq sırası</option><option value="asc">Əvvəlcə ucuz</option><option value="desc">Əvvəlcə baha</option>
      </select>
    </div><div className="catalog-layout"><div className="product-grid">{display.map((flower) => <FlowerCard key={flower.id} flower={flower} quantity={cart.find((item) => item.id === flower.id)?.quantity ?? 0} favorite={favorites.includes(flower.id)} change={change} toggleFavorite={toggleFavorite} />)}{!display.length && <div className="no-results"><Search size={25}/><h2>Nəticə tapılmadı</h2><p>Başqa ad, rəng və ya üslub seçin.</p><button className="quiet-button" onClick={() => {setQuery(""); setMood("Hamısı"); setSort("default");}}>Filtrləri təmizlə</button></div>}</div><aside className="catalog-note"><Sparkles size={21}/><h2>Nə qədər xərcləmək istəyirsiniz?</h2><p>Məbləği daxil edin və uyğun güllərə baxın.</p><button className="inline-link" onClick={() => go("assistant")}>Büdcəyə görə seç <ArrowRight size={16}/></button></aside></div></section>;
}

function FlowerCard({ flower, quantity, favorite, change, toggleFavorite }: { flower: Flower; quantity: number; favorite: boolean; change: (flower: Flower, delta: number) => void; toggleFavorite: (id: number) => void }) {
  const { lang } = useLang();
  const actionLabel = (action: string) => `${labelFor(flower.name, lang)} ${labelFor(action, lang)}`;
  return <article className="flower-card"><div className="product-image"><img src={flower.image} alt={flower.name} loading="lazy"/><button className={favorite ? "heart active" : "heart"} onClick={() => toggleFavorite(flower.id)} aria-pressed={favorite} aria-label={actionLabel(favorite ? "sevimlilərdən çıxar" : "sevimlilərə əlavə et")}><Heart size={18} fill={favorite ? "currentColor" : "none"}/></button>{flower.palette && <span>{flower.palette}</span>}</div><div className="product-detail"><div><h2>{flower.name}</h2><StoreLabel id={flower.id}/><p>{price(flower.price)} <span>/ ədəd</span></p></div><div className="counter"><button disabled={!quantity} onClick={() => change(flower, -1)} aria-label={actionLabel("sayını azalt")}><Minus size={15}/></button><b>{quantity}</b><button disabled={quantity >= 99} onClick={() => change(flower, 1)} aria-label={actionLabel("səbətə əlavə et")}><Plus size={16}/></button></div></div>{flower.story && <p className="flower-story">{flower.story}</p>}</article>;
}

function Services({ go }: { go: (view: View) => void }) {
  const services = [
    ["Fərdi gül seçimi", "Gül növlərini və hər birinin sayını seçin.", "catalog"],
    ["Büdcəyə uyğun seçim", "Büdcənizi və istədiyiniz üslubu qeyd edin.", "assistant"],
    ["Özəl günlər", "Vacib tarixləri yadda saxlayın və təqviminizə əlavə edin.", "planner"],
    ["Çatdırılma", "Ünvanınıza uyğun çatdırılma haqqını hesablayın.", "delivery"],
    ["Daimi müştəri endirimləri", "Endirim faizini və növbəti səviyyəyə qalan məbləği görün.", "loyalty"],
  ] as const;
  return <section className="services-page">
    <div className="services-hero">
      <div>
        <p className="eyebrow">FLORÈ XİDMƏTLƏRİ</p>
        <h1>Seçimdən<br/><em>çatdırılmaya.</em></h1>
        <p>Gül seçimi, buketin hazırlanması və çatdırılma ilə bağlı xidmətlərimizlə tanış olun.</p>
        <button className="primary" onClick={() => go("catalog")}>Gülləri seç <ArrowRight size={17}/></button>
      </div>
      <img src={flowers[0].image} alt="Qırmızı qızılgül" />
    </div>
    <div className="service-ledger">
      <div className="ledger-head"><p className="eyebrow">XİDMƏTLƏR</p></div>
      {services.map(([title, description, target], index) =>
        <article key={target}>
          <b>{String(index + 1).padStart(2, "0")}</b><h2>{title}</h2><p>{description}</p>
          <button onClick={() => go(target)} aria-label={title}><ArrowRight size={18}/></button>
        </article>)}
    </div>
    <div className="service-cta"><Flower2 size={30}/>
      <div><p className="eyebrow">FLORÈ KOMANDASI</p><h2>Sualınız var?</h2>
        <p>Sifariş və çatdırılma ilə bağlı bizə yazın.</p></div>
      <button className="primary" onClick={() => go("contact")}>Bizimlə əlaqə <ArrowRight size={17}/></button>
    </div>
  </section>;
}

function Delivery({ go }: { go: (view: View) => void }) {
  const [zone, setZone] = useState<DeliveryZone>("central"); const [amount, setAmount] = useState(50);
  const fee = zone === "central" ? amount >= 100 ? 0 : 10 : 25;
  return <section className="delivery-page"><div className="delivery-hero"><div><p className="eyebrow">ÇATDIRILMA VƏ ÖDƏNİŞ</p><h1>Çatdırılma<br/><em>şərtləri</em></h1><p>Çatdırılma haqqı ünvandan və güllərin ümumi qiymətindən asılıdır. Vaxtı sizinlə əlaqə saxlayaraq təsdiqləyirik.</p><button className="primary" onClick={() => go("catalog")}>Gülləri seç <ArrowRight size={17}/></button></div><div className="delivery-art"><Truck size={38}/><p>Çatdırılma saatları</p><b>10:00 — 19:00</b><span>Vaxtı sizinlə razılaşdırırıq</span></div></div><div className="delivery-rules"><article><span>01</span><h2>Mərkəzi Bakı rayonları</h2><b>100 AZN və daha çox olduqda pulsuz</b><p>100 AZN-dən aşağı məbləğlər üçün çatdırılma haqqı 10 AZN-dir.</p></article><article><span>02</span><h2>Bakı ətrafı ərazilər</h2><b>25 AZN</b><p>Abşeron, Sumqayıt və Xırdalan üçün sabit çatdırılma haqqı tətbiq edilir.</p></article><article><span>03</span><h2>Yekun təsdiq</h2><b>Sizinlə əlaqə saxlayırıq</b><p>Sifarişdən sonra güllərin mövcudluğunu, ünvanı və çatdırılma vaxtını dəqiqləşdiririk.</p></article></div><section className="delivery-calculator"><div><p className="eyebrow">ÇATDIRILMA KALKULYATORU</p><h2>Çatdırılma haqqını<br/><em>hesablayın</em></h2><p>Güllərin endirimdən əvvəlki qiymətini daxil edin və çatdırılma ərazisini seçin.</p></div><div className="calculator-card"><label>Güllərin ümumi qiyməti<input type="number" min="0" value={amount} onChange={(event) => setAmount(Math.max(0, Number(event.target.value) || 0))}/><span>AZN</span></label><label>Çatdırılma zonası<select value={zone} onChange={(event) => setZone(event.target.value as DeliveryZone)}><option value="central">Mərkəzi Bakı rayonları</option><option value="outer">Bakı ətrafı, Abşeron, Sumqayıt, Xırdalan</option></select></label><div><span>Çatdırılma haqqı</span><b>{fee === 0 ? "Pulsuz" : `${fee} AZN`}</b></div><small>{zone === "central" && amount >= 100 ? "100 AZN həddinə çatdığınız üçün çatdırılma pulsuzdur." : "Yekun məbləğ sifariş xülasəsində yenidən yoxlanacaq."}</small></div></section><section className="faq"><p className="eyebrow">TEZ-TEZ VERİLƏN SUALLAR</p><div><details open><summary>Çatdırılma vaxtını seçə bilərəm?</summary><p>Bəli. Sifariş zamanı istədiyiniz vaxtı seçin. Həmin vaxtın uyğunluğunu sizinlə dəqiqləşdirəcəyik.</p></details><details><summary>Onlayn ödəniş edə bilərəm?</summary><p>Hazırda ödəniş çatdırılma zamanı nağd qəbul edilir.</p></details><details><summary>Sifarişimi necə izləyəcəyəm?</summary><p>Hesabınıza daxil olub “Sifarişlərim” bölməsində sifarişin hansı mərhələdə olduğunu görə bilərsiniz.</p></details></div></section></section>;
}

function Assistant({ addSelection, go }: { addSelection: (selection: CartItem[]) => void; go: (view: View) => void }) {
  const { lang } = useLang();
  const [budget, setBudget] = useState("40");
  const [mood, setMood] = useState<Mood | "">("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [selection, setSelection] = useState<CartItem[]>([]);
  const [requested, setRequested] = useState(false);

  async function suggest(value: string, style: Mood | "") {
    if (busy) return;
    setSelection([]);
    setRequested(false);
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 4 || amount > 500) {
      setNote("4–500 AZN aralığında tam ədəd daxil edin.");
      return;
    }
    setBudget(value);
    setMood(style);
    setBusy(true);
    setNote("");
    try {
      const result = await api<{items: {id: number; quantity: number; price_minor: number}[]}>("/assistant/recommend", {
        method: "POST", body: { budget: amount, mood: style || null },
      });
      setSelection(result.items.flatMap(line => {
        const flower = flowers.find(item => item.id === line.id);
        return flower ? [{ ...flower, price: line.price_minor / 100, quantity: line.quantity }] : [];
      }));
      setRequested(true);
    } catch {
      setNote("Təklif hazırlamaq mümkün olmadı. Yenidən cəhd edin.");
    } finally { setBusy(false); }
  }

  function parse(event: FormEvent) {
    event.preventDefault();
    const text = searchable(message);
    const sum = text.match(/\d+(?:[.,]\d+)?/);
    const style = moods.find(item => [item, labelFor(item, lang)].some(word => text.includes(searchable(word))));
    if ((!sum && !style) || /-\s*\d/.test(text)) {
      setNote("Məbləğ və ya siyahıdakı üslublardan birini yazın.");
      return;
    }
    void suggest(sum?.[0] ?? budget, style ?? mood);
  }

  const total = selection.reduce((sum, item) => sum + item.price * item.quantity, 0);
  function reset() { setSelection([]); setRequested(false); setNote(""); }
  return <section className="assistant-page">
    <div className="assistant-intro">
      <p className="eyebrow">BÜDCƏ KÖMƏKÇİSİ</p>
      <h1>Büdcənizə uyğun<br/><em>gül seçimi</em></h1>
      <p>4–500 AZN aralığında məbləğ seçin. Təklifə ən çox üç növ gül daxildir. Çatdırılma ayrıca hesablanır.</p>
      <div className="prompt-chips">{([["25","Minimal"],["40","Zərif"],["60","Romantik"]] as const).map(([value,style]) =>
        <button key={style} disabled={busy} onClick={() => {setMessage(""); void suggest(value,style);}}>{value} AZN · <span>{style}</span></button>)}</div>
    </div>
    <div className="assistant-workspace">
      <section className="chat-panel">
        <div className="chat-head"><span><Sparkles size={17}/> Sürətli seçim</span></div>
        <form onSubmit={parse}>
          <input required value={message} maxLength={100} onChange={event => { reset(); setMessage(event.target.value); }}
            placeholder="Məsələn, 40 AZN, pastel" aria-label="Məbləğ və üslub" disabled={busy}/>
          <button disabled={busy} aria-label="Təklif al"><ArrowRight size={18}/></button>
        </form>
      </section>
      <section className="recommendation">
        <form onSubmit={event => {event.preventDefault(); void suggest(budget,mood);}} noValidate>
          <div className="builder-controls"><label>Büdcə<input disabled={busy} type="number" min="4" max="500" value={budget}
            onChange={event => {reset(); setMessage(""); setBudget(event.target.value);}}/><span>AZN</span></label>
            <select value={mood} disabled={busy} onChange={event => {reset(); setMessage(""); setMood(event.target.value as Mood | "");}} aria-label="Üslub">
              <option value="">Bütün üslublar</option>{moods.map(item => <option value={item} key={item}>{item}</option>)}
            </select>
          </div>
          <button className="primary" disabled={busy}>{busy ? "Hesablanır…" : "Təklif al"}</button>
        </form>
        <div aria-live="polite">{note && <p className="assistant-note">{note}</p>}
          {requested && !selection.length && <p>Bu üslubda daha ucuz gül yoxdur. Büdcəni artırın və ya üslubu dəyişin.</p>}
        </div>
        {selection.length > 0 && <>
          <div className="assistant-products">{selection.map(item => <div key={item.id}>
            <img src={item.image} alt={item.name}/><span><b>{item.quantity} × <span>{item.name}</span></b><small>{price(item.quantity * item.price)}</small></span>
          </div>)}</div>
          <div className="recommendation-total"><span>Cəmi</span><b>{price(total)}</b></div>
          <button className="primary" onClick={() => addSelection(selection)}>Səbətə əlavə et <ArrowRight size={17}/></button>
        </>}
        <button className="quiet-button center" onClick={() => go("catalog")}>Kataloqa bax</button>
      </section>
    </div>
  </section>;
}

function Planner({ go, user }: { go: (view: View) => void; user: User | null }) {
  const { lang, locale } = useLang();
  const [occasions, setOccasions] = useState<Occasion[]>(() => {
    if (user) return [];
    const saved = storage<Occasion[]>("flore-occasions", []);
    return Array.isArray(saved) ? saved.filter(o => o && typeof o.date === "string" && typeof o.person === "string") : [];
  });
  useEffect(() => {
    if (!user) {
      try { localStorage.setItem("flore-occasions", JSON.stringify(occasions)); } catch { /* yaddaş bağlıdır */ }
    }
  }, [occasions, user]);
  const [form, setForm] = useState({ title: "Ad günü", person: "", date: "", reminder: "3 gün əvvəl" }); const [message, setMessage] = useState("");
  const { token } = useAuth();
  useEffect(() => {
    if (!user) return;
    api<{ id: number; title: string; recipient_name: string; event_date: string; reminder: string }[]>("/occasions", { token })
      .then((saved) => setOccasions(saved.map((item) => ({ id: item.id, title: item.title, person: item.recipient_name, date: item.event_date.slice(0, 10), reminder: item.reminder }))))
      .catch(() => setMessage("Tarixlər yüklənmədi. Bağlantını yoxlayın."));
  }, [user, token, setOccasions]);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (form.person.trim().length < 2 || !form.date || form.date < bakuToday()) { setMessage("Adı və tarixi düzgün daxil edin."); return; } setMessage("");
    if (!user) { setOccasions([...occasions, { ...form, id: Date.now() }]); setForm({ title: "Ad günü", person: "", date: "", reminder: "3 gün əvvəl" }); return; }
    try {
      const saved = await api<{ id: number; title: string; recipient_name: string; event_date: string; reminder: string }>("/occasions", { method: "POST", token, body: { title: form.title, recipient_name: form.person, event_date: `${form.date}T00:00:00`, reminder: form.reminder } });
      setOccasions([...occasions, { id: saved.id, title: saved.title, person: saved.recipient_name, date: saved.event_date.slice(0, 10), reminder: saved.reminder }]); setForm({ title: "Ad günü", person: "", date: "", reminder: "3 gün əvvəl" });
    } catch (error) { setMessage((error instanceof Error && error.message) || "Tarix yadda saxlanmadı."); }
  };
  const remove = async (occasion: Occasion) => {
    setMessage("");
    if (user) { try { await api<void>(`/occasions/${occasion.id}`, { method: "DELETE", token }); } catch (error) { setMessage((error instanceof Error && error.message) || "Tarix silinmədi."); return; } }
    setOccasions(occasions.filter((item) => item.id !== occasion.id));
  };
  return <section className="planner-page"><div className="planner-intro"><p className="eyebrow">ÖZƏL GÜNLƏR</p><h1>Özəl günlər<br/><em>təqvimi</em></h1><p>{user ? "Tarixlər hesabınızda saxlanır. Xatırlatma üçün təqvim faylını endirib cihazınızda açın." : "Tarixlər yalnız bu brauzerdə saxlanır. Xatırlatma üçün təqvim faylını endirib cihazınızda açın."}</p></div><div className="planner-layout"><form className="occasion-form" onSubmit={submit}><h2>Yeni tarix əlavə et</h2><label>Hadisə<select value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })}>{["Ad günü", "İldönümü", "Sevgililər günü", "Analar günü", "Müəllimlər günü", "Özəl tarix"].map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label>Alıcı<input required maxLength={100} value={form.person} onChange={(event) => setForm({ ...form, person: event.target.value })} placeholder="Məsələn: Aysel"/></label><label>Tarix<input required type="date" min={bakuToday()} value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })}/></label><label>Xatırlatma<select value={form.reminder} onChange={(event) => setForm({ ...form, reminder: event.target.value })}><option value="7 gün əvvəl">7 gün əvvəl</option><option value="3 gün əvvəl">3 gün əvvəl</option><option value="1 gün əvvəl">1 gün əvvəl</option><option value="Yalnız həmin gün">Yalnız həmin gün</option></select></label><button className="primary">Tarixi yadda saxla <CalendarDays size={17}/></button>{message && <p className="planner-message" role="alert">{message}</p>}</form><div className="occasion-list"><div className="list-title"><div><p className="eyebrow">TƏQVİM</p><h2>Tarixləriniz</h2></div><span>{occasions.length}</span></div>{occasions.length ? [...occasions].sort((a, b) => a.date.localeCompare(b.date)).map((occasion) => <article key={occasion.id}><div className="date-pill"><b>{new Date(`${occasion.date}T00:00:00`).getDate()}</b><span>{locale === "az-AZ" ? occasion.date.slice(5,7) : new Date(occasion.date+"T12:00:00").toLocaleDateString(locale,{month:"short"})}</span></div><div><h3>{occasion.title}</h3><p><span translate="no">{occasion.person}</span> · <span>{occasion.reminder}</span></p><button className="calendar-export" onClick={() => calendarFile({...occasion, title: labelFor(occasion.title, lang)})}>Təqvim faylını endir</button></div><button onClick={() => remove(occasion)} aria-label="Tarixi sil"><Trash2 size={17}/></button></article>) : <div className="planner-empty"><CalendarDays size={29}/><h3>Təqviminiz boşdur</h3><p>Ad günü və ya ildönümü əlavə edin.</p><button className="quiet-button" onClick={() => go("catalog")}>Güllərə bax</button></div>}</div></div></section>;
}

function Favorites({ cart, favorites, change, toggleFavorite, go }: { cart: CartItem[]; favorites: number[]; change: (flower: Flower, delta: number) => void; toggleFavorite: (id: number) => void; go: (view: View) => void }) {
  const allFlowers = useAllFlowers(); const selected = allFlowers.filter((flower) => favorites.includes(flower.id)); return <section className="favorites-page"><p className="eyebrow">SEVİMLİLƏR</p><h1>Saxladığınız<br/><em>güllər</em></h1>{selected.length ? <div className="product-grid favorite-grid">{selected.map((flower) => <FlowerCard key={flower.id} flower={flower} quantity={cart.find(item => item.id === flower.id)?.quantity ?? 0} favorite change={change} toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state large"><Heart size={30}/><h2>Sevimlilər siyahısı boşdur</h2><p>Gülü yadda saxlamaq üçün şəklin üzərindəki ürəyə toxunun.</p><button className="primary" onClick={() => go("catalog")}>Kataloqa keç <ArrowRight size={17}/></button></div>}</section>;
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
  return <section className="loyalty-page"><div className="loyalty-hero"><div><p className="eyebrow">FLORÈ STATUS</p><h1>Daimi müştəri<br/><em>endirimləri</em></h1><p>Endirim səviyyəsi çatdırılmış sifarişlərdəki güllərin endirimdən əvvəlki qiymətinə əsasən hesablanır. Çatdırılma haqqı bu məbləğə daxil deyil.</p>{!user && <button className="primary" onClick={openAuth}>Hesaba daxil ol <ArrowRight size={17}/></button>}</div><aside className="loyalty-card">{state === "loading" ? <p>Hesab məlumatları yüklənir…</p> : state === "error" ? <><p className="eyebrow">MƏLUMAT ƏLÇATMAZDIR</p><h2>Endirim məlumatı yüklənmədi. Yenidən cəhd edin.</h2></> : user && loyalty ? <><p className="eyebrow">AKTİV STATUS</p><h2>{loyalty.level}</h2><b>{loyalty.discount_percent}% endirim</b><p>{loyalty.next_level && loyalty.amount_to_next_minor !== null ? <>{loyalty.next_level} · <span>Qalan məbləğ</span> {minorPrice(loyalty.amount_to_next_minor)}</> : "Ən yüksək statusdasınız."}</p></> : <><p className="eyebrow">QONAQ REJİMİ</p><h2>İlk sifarişdən 2% endirim</h2><p>Qeydiyyatdan sonra SILVER statusu və 2% endirim aktivləşir.</p></>}</aside></div><div className="status-grid">{levels.map((level) => <article className={loyalty?.level === level.name ? "active" : ""} key={level.name}><span>{level.name}</span><b>{level.discount}</b><p>{level.amount}</p></article>)}</div>{user && loyalty?.history.length ? <section className="loyalty-history"><p className="eyebrow">STATUS TARİXÇƏSİ</p><h2>Hesab hərəkətləri</h2>{loyalty.history.map((event, index) => <div key={`${event.created_at}-${index}`}><span>{event.previous_level?.toUpperCase() || "Yeni hesab"} <ArrowRight size={13}/> {event.new_level.toUpperCase()}</span><p>{new Date(event.created_at).toLocaleDateString("en-GB")}</p></div>)}</section> : null}</section>;
}

type AccountOrder = { id: number; status: string; total_minor: number; delivery_minor: number; created_at: string };
type Recipient = { id: number; name: string; phone: string | null; address: string | null; favorite_flowers: string | null };

function AccountPage({ user, openAuth, go }: { user: User | null; openAuth: () => void; go: (view: View) => void }) {
  const [tab, setTab] = useState<"orders" | "people">("people"); const [orders, setOrders] = useState<AccountOrder[]>([]); const [people, setPeople] = useState<Recipient[]>([]); const [message, setMessage] = useState("");
  const { token } = useAuth();
  useEffect(() => { if (!user) return; Promise.all([api<AccountOrder[]>("/orders/me", { token }), api<Recipient[]>("/recipients", { token })]).then(([savedOrders, savedPeople]) => { setOrders(savedOrders); setPeople(savedPeople); }).catch(() => setMessage("Hesab məlumatları hazırda yüklənmədi.")); }, [user, token]);
  const addPerson = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = event.currentTarget; const data = Object.fromEntries(new FormData(form).entries()); setMessage(""); try { const saved = await api<Recipient>("/recipients", { method: "POST", token, body: data }); setPeople((items) => [saved, ...items]); form.reset(); } catch (error) { setMessage(error instanceof Error ? error.message : "Alıcı yadda saxlanmadı."); } };
  const removePerson = async (id: number) => { try { await api<void>(`/recipients/${id}`, { method: "DELETE", token }); setPeople((items) => items.filter((item) => item.id !== id)); } catch (error) { setMessage(error instanceof Error ? error.message : "Alıcı silinmədi."); } };
  if (!user) return <section className="account-page guest-account"><p className="eyebrow">FLORÈ HESAB</p><h1>Şəxsi<br/><em>kabinet</em></h1><p>Sifarişlərinizi və saxlanmış alıcıları görmək üçün daxil olun.</p><button className="primary" onClick={openAuth}>Daxil ol və ya qeydiyyatdan keç <ArrowRight size={17}/></button></section>;
  return <section className="account-page"><div className="account-hero"><div><p className="eyebrow">FLORÈ HESAB</p><h1>Salam,<br/><em>{user.full_name.split(" ")[0]}.</em></h1><p>Tez-tez gül göndərdiyiniz şəxslərin ünvanlarını burada saxlayın.</p></div><div className="account-shortcuts"><button onClick={() => go("loyalty")}><span>Statusunuz</span><b>{user.loyalty_level?.toUpperCase() || "Statusa bax"}</b><ArrowRight size={16}/></button><button onClick={() => go("favorites")}><span>Sevimlilər</span><b>Güllərə bax</b><ArrowRight size={16}/></button><button onClick={() => go("planner")}><span>Özəl günlər</span><b>Ünvanı qeyd edin</b><ArrowRight size={16}/></button></div></div><div className="account-tabs"><button className={tab === "orders" ? "active" : ""} onClick={() => setTab("orders")}>Sifarişlər</button><button className={tab === "people" ? "active" : ""} onClick={() => setTab("people")}>Alıcılar</button></div>{tab === "orders" && <section className="account-panel"><div className="panel-title"><div><p className="eyebrow">SİFARİŞ SORĞULARI</p><h2>Sifariş tarixçəsi</h2></div><button className="quiet-button" onClick={() => go("catalog")}>Yeni seçim <ArrowRight size={16}/></button></div>{orders.length ? <div className="order-list">{orders.map((order) => <article key={order.id}><span>#{order.id}</span><div><b>{statusLabels[order.status] ?? "Yeniləndi"}</b><small>{new Date(order.created_at).toLocaleDateString("en-GB")}</small></div><strong>{minorPrice(order.total_minor)}</strong></article>)}</div> : <div className="account-empty"><ShoppingBag size={25}/><p>Bu hesabdan hələ sifariş verilməyib.</p></div>}</section>}{tab === "people" && <section className="account-panel people-panel"><div className="panel-title"><div><p className="eyebrow">SAXLANILMIŞ ALICILAR</p><h2>Alıcı məlumatları</h2></div></div><div className="people-grid"><form onSubmit={addPerson}><label>Ad, soyad<input name="name" required minLength={2} placeholder="Məsələn: Aysel Məmmədova"/></label><label>Telefon<input name="phone" type="tel" placeholder="+994 50 000 00 00"/></label><label>Ünvan<input name="address" placeholder="Rayon və ünvan"/></label><label>Sevdiyi güllər<input name="favorite_flowers" placeholder="Məsələn: pion, lalə"/></label><button className="primary">Alıcını yadda saxla <Check size={16}/></button></form><div className="people-list">{people.length ? people.map((person) => <article key={person.id}><div><b>{person.name}</b><p>{person.phone || "Telefon qeyd edilməyib"}</p>{person.favorite_flowers && <small>{person.favorite_flowers}</small>}</div><button onClick={() => removePerson(person.id)} aria-label={`${person.name} sil`}><Trash2 size={16}/></button></article>) : <div className="account-empty"><p>Hələ alıcı əlavə edilməyib.</p></div>}</div></div></section>}{message && <p className="account-message" role="alert">{message}</p>}</section>;
}

function bakuToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Baku" }).format(new Date());
}

function Checkout({ plan, detach, cart, total, change, go, user, complete }: { plan: BouquetPlan | null; detach: () => void; cart: CartItem[]; total: number; change: (flower: Flower, delta: number) => void; go: (view: View) => void; user: User | null; complete: (order: Order) => void }) {
  const [note, setNote] = useState(""); const [cardStyle, setCardStyle] = useState<"rose" | "ivory" | "night">("rose");
  const [zone, setZone] = useState<DeliveryZone>(""); const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteState, setQuoteState] = useState<"idle" | "loading" | "error">("idle"); const [message, setMessage] = useState(""); const [submitting, setSubmitting] = useState(false);
  const { token } = useAuth();
  const [retry, setRetry] = useState(0);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  useEffect(() => {
    let live = true;
    setRecipients([]);
    if (token && user) api<Recipient[]>("/recipients", { token })
      .then(people => { if (live) setRecipients(people); })
      .catch(() => { /* Əllə ünvan daxil etmək həmişə mümkündür. */ });
    return () => { live = false; };
  }, [token, user]);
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

  if (!cart.length) return <section className="empty-page"><ShoppingBag size={31}/><h1>Səbətiniz boşdur.</h1><p>Sifarişə başlamaq üçün kataloqdan gül seçin.</p><button className="primary" onClick={() => go("catalog")}>Kataloqa bax <ArrowRight size={17}/></button></section>;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (lock.current || quoteState === "loading") return;
    if (plan && !selectionMatchesPlan(cart, plan)) {
      setInvalid("");
      setMessage("Güllər və ya onların sayı dəyişib. Planı yeniləyin və ya sifarişdən çıxarın.");
      return;
    }
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    const messages: Record<string, string> = {
      contact_name: "Ad və soyadınızı daxil edin.",
      phone: "Telefon nömrəsini yoxlayın.",
      recipient_name: "Alıcının adını daxil edin.",
      address: "Çatdırılma ünvanını ətraflı yazın.",
      delivery_zone: "Çatdırılma ərazisini seçin.",
    };
    for (const name of Object.keys(messages)) {
      const field = form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
      const value = field.value.trim();
      const invalidPhone = name === "phone" && (!/^\+?[0-9 ()-]+$/.test(value) || !/^\d{5,15}$/.test(value.replace(/\D/g, "")));
      if (invalidPhone || !value || !field.validity.valid || (field instanceof HTMLInputElement && value.length < field.minLength)) {
        setMessage(messages[name]);
        setInvalid(name);
        field.focus();
        return;
      }
      values[name] = value;
    }
    const date = form.elements.namedItem("delivery_date") as HTMLInputElement;
    if (!date.validity.valid || (date.value && date.value < bakuToday())) {
      setMessage("Bu günə və ya sonrakı günlərə aid tarix seçin.");
      setInvalid("delivery_date");
      date.focus();
      return;
    }
    if (!zone || !quote) { setRetry((n) => n + 1); return; }
    lock.current = true;
    setInvalid("");
    setSubmitting(true);
    setMessage("");
    try {
      const order = await api<Order>("/orders/request", { method: "POST", token, body: { contact_name: values.contact_name, phone: values.phone, recipient_name: values.recipient_name, address: values.address, delivery_zone: zone, delivery_date: values.delivery_date || null, delivery_slot: values.delivery_slot || null, note, card_style: cardStyle, bouquet_plan_id: plan?.id, expected_total_minor: quote.total_minor, items } });
      complete(order);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setQuote(null);
        setQuoteState("error");
      }
      setMessage((error instanceof Error && error.message) || "Sifarişi təsdiqləmək mümkün olmadı. Bağlantını yoxlayın.");
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  };
  return <section className="checkout-page"><div className="checkout-title"><p className="eyebrow">SİFARİŞİN RƏSMİLƏŞDİRİLMƏSİ</p><h1>Sifariş<br/><em>məlumatları</em></h1><p className="checkout-lede">Əlaqə məlumatlarını və ünvanı yoxlayın. Sifarişdən sonra vaxtı sizinlə dəqiqləşdirəcəyik.</p></div><form noValidate onSubmit={submit} className="checkout-grid" aria-busy={submitting}
      onChange={() => { if (invalid) { setInvalid(""); setMessage(""); } }}><div className="checkout-fields"><section><h2>1. Əlaqə məlumatları</h2><div className="two-input"><label>Ad, soyad<input name="contact_name" aria-invalid={invalid === "contact_name"} defaultValue={user?.full_name} maxLength={100} required minLength={2} placeholder="Adınız"/>{invalid === "contact_name" && <small role="alert" className="summary-error">{message}</small>}</label>
        <label>Telefon<input name="phone" aria-invalid={invalid === "phone"} defaultValue={user?.phone ?? ""} maxLength={30} required type="tel" minLength={5} placeholder="+994 50 000 00 00"/>{invalid === "phone" && <small role="alert" className="summary-error">{message}</small>}</label></div></section>
      <section><h2>2. Çatdırılma</h2>
        {recipients.length > 0 && <label>Saxlanmış alıcı<select defaultValue="" onChange={event => {
          const recipient = recipients.find(person => person.id === Number(event.target.value));
          const form = event.currentTarget.form;
          if (!form) return;
          (form.elements.namedItem("recipient_name") as HTMLInputElement).value = recipient?.name ?? "";
          (form.elements.namedItem("address") as HTMLInputElement).value = recipient?.address ?? user?.address ?? "";
          setInvalid(""); setMessage("");
        }}><option value="">Əllə daxil edin</option>{recipients.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}
        <label>Alıcının adı<input name="recipient_name" aria-invalid={invalid === "recipient_name"} maxLength={100} required minLength={2} placeholder="Alıcının adı"/>{invalid === "recipient_name" && <small role="alert" className="summary-error">{message}</small>}</label>
        <label>Ünvan<input name="address" aria-invalid={invalid === "address"} defaultValue={user?.address ?? ""} maxLength={255} required minLength={5} placeholder="Rayon, küçə, bina və mənzil"/>{invalid === "address" && <small role="alert" className="summary-error">{message}</small>}</label>
        <label>Çatdırılma ərazisi<select name="delivery_zone" aria-invalid={invalid === "delivery_zone"} value={zone} onChange={(event) => setZone(event.target.value as DeliveryZone)} required><option value="">Ərazini seçin</option><option value="central">Mərkəzi Bakı rayonları</option><option value="outer">Bakı ətrafı, Abşeron, Sumqayıt, Xırdalan</option></select>{invalid === "delivery_zone" && <small role="alert" className="summary-error">{message}</small>}</label><div className="two-input"><label>Tarix<input name="delivery_date" type="date" min={bakuToday()} aria-invalid={invalid === "delivery_date"}/>{invalid === "delivery_date" && <small role="alert" className="summary-error">{message}</small>}</label>
        <label>Vaxt aralığı<select name="delivery_slot" defaultValue=""><option value="">Dəqiqləşdiriləcək</option><option>10:00–13:00</option><option>13:00–16:00</option><option>16:00–19:00</option></select></label></div><div className="delivery-unavailable"><Clock3 size={18}/><span>Sifarişi aldıqdan sonra çatdırılma vaxtını sizinlə dəqiqləşdirəcəyik.</span></div></section>
      <section><h2>3. Təbrik kartı</h2><GreetingCards style={cardStyle} onChange={setCardStyle} note={note}/><label>Təbrik mətni<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={180} placeholder="Təbrikinizi yazın"/></label></section></div>
    <aside className="order-summary"><p className="eyebrow">SİFARİŞ XÜLASƏSİ</p>
        {plan && <section className="attached-plan">
          <strong>Buket planı</strong>
          <p>{plan.style} · {plan.shape} · {plan.wrapping}</p>
          {!selectionMatchesPlan(cart, plan) && <p role="alert">Güllər və ya onların sayı dəyişib. Planı yeniləyin və ya sifarişdən çıxarın.</p>}
          <button type="button" disabled={submitting} onClick={() => go("studio")}>Planı yenilə</button>
          <button type="button" disabled={submitting} onClick={detach}>Planı çıxar</button>
        </section>}{cart.map((item) => <div className="summary-item" key={item.id}><img src={item.image} alt={item.name}/><span><b>{item.name}</b><small>{price(item.price)} <span>/ ədəd</span></small></span><div className="summary-counter"><button type="button" disabled={submitting} onClick={() => change(item, -1)} aria-label={`${item.name} sayını azalt`}><Minus size={13}/></button><b>{item.quantity}</b><button type="button" disabled={submitting || item.quantity >= 99} onClick={() => change(item, 1)} aria-label={`${item.name} sayını artır`}><Plus size={13}/></button></div><strong>{price(item.price * item.quantity)}</strong></div>)}
      <div className="price-breakdown"><span><i>Güllərin qiyməti</i><b>{minorPrice(quote?.subtotal_minor ?? Math.round(total * 100))}</b></span><span><i>Çatdırılma</i><b>{quote ? minorPrice(quote.delivery_minor) : zone ? "Hesablanmayıb" : "Ərazi seçin"}</b></span>{quote?.discount_minor ? <span className="discount-line"><i>{quote.loyalty_label} endirimi ({quote.discount_percent}%)</i><b>−{minorPrice(quote.discount_minor)}</b></span> : null}</div><div className="summary-total"><span>Yekun</span><b>{minorPrice(quote?.total_minor ?? Math.round(total * 100))}</b></div>{!quote && <p className="summary-note">İlkin məbləğdir. Çatdırılma haqqı və mümkün endirim ərazi seçildikdən sonra hesablanır.</p>}{quoteState === "loading" && <p className="summary-note">Məbləğ hesablanır…</p>}{!invalid && message && <p className="summary-error" role="alert">{message}</p>}<fieldset><legend>Ödəniş</legend><label><input type="radio" name="payment" defaultChecked/> Çatdırılma zamanı nağd</label><p>Ödənişi sifarişi təhvil alanda edin.</p></fieldset>{quoteState === "error"
        ? <button type="button" className="primary" onClick={() => setRetry((n) => n + 1)}>Qiyməti yenidən hesabla</button>
        : <button type="submit" className="primary" disabled={quoteState === "loading" || submitting}>
          {submitting ? "Sorğu göndərilir…" : quoteState === "loading" ? "Hesablanır…" : <>Sifarişi göndər <ArrowRight size={17}/></>}
        </button>}<small>{user ? "Endirim yalnız güllərin qiymətinə tətbiq olunur." : "Qeydiyyatdan keçərək güllərə 2% endirim əldə edə bilərsiniz."}</small></aside></form></section>;
}

function Cart({ drawer, close, cart, total, change, go }: { drawer: boolean; close: () => void; cart: CartItem[]; total: number; change: (flower: Flower, delta: number) => void; go: (view: View) => void }) {
  const panel = useRef<HTMLElement>(null);
  const onClose = useRef(close);
  onClose.current = close;
  useEffect(() => {
    if (!drawer) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector("button")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose.current();
      if (event.key !== "Tab") return;
      const buttons = panel.current?.querySelectorAll("button:not(:disabled)");
      if (!buttons?.length) return;
      const first = buttons[0] as HTMLButtonElement;
      const last = buttons[buttons.length - 1] as HTMLButtonElement;
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [drawer]);
  if (!drawer) return null;
  return <><button className="cart-overlay open" tabIndex={-1} aria-hidden="true" onClick={close}/><aside ref={panel} className="cart-drawer open" role="dialog" aria-modal="true" aria-label="Səbət"><button className="drawer-close" onClick={close} aria-label="Səbəti bağla"><X/></button><p className="eyebrow">SƏBƏT</p><h2>Seçdiyiniz güllər</h2>{cart.length ? <><div className="drawer-list">{cart.map((item) => <article key={item.id}><img src={item.image} alt={item.name}/><div><h3>{item.name}</h3><p>{price(item.price)} <span>/ ədəd</span></p><div className="mini-counter"><button aria-label={`${item.name} sayını azalt`} onClick={() => change(item, -1)}><Minus size={13}/></button><b>{item.quantity}</b><button disabled={item.quantity >= 99} aria-label={`${item.name} sayını artır`} onClick={() => change(item, 1)}><Plus size={13}/></button></div></div><strong>{price(item.price * item.quantity)}</strong></article>)}</div><div className="drawer-total"><span>Cəmi</span><b>{price(total)}</b></div><button className="quiet-button studio-link" onClick={() => go("studio")}><Flower2 size={17}/> Buket planı hazırla</button><button className="primary full" onClick={() => { close(); go("checkout"); }}>Sifarişə keç <ArrowRight size={17}/></button></> : <div className="drawer-empty"><ShoppingBag size={28}/><p>Səbətiniz boşdur.</p><button className="quiet-button" onClick={() => go("catalog")}>Kataloqa bax</button></div>}</aside></>;
}

function Footer({ go, registerCompany }: { go: (view: View) => void; registerCompany: () => void }) { return <footer><div><button className="footer-brand" onClick={() => go("home")}>Florè</button><p>Bakıda fərdi buketlərin hazırlanması və çatdırılması.</p></div><div><p className="footer-label">KƏŞF ET</p><button onClick={() => go("catalog")}>Güllər</button><button onClick={() => go("services")}>Xidmətlər</button><button onClick={() => go("planner")}>Özəl günlər</button></div><div><p className="footer-label">MƏLUMAT</p><button onClick={() => go("delivery")}>Çatdırılma və ödəniş</button><button onClick={() => go("loyalty")}>Statuslar</button><button onClick={() => go("assistant")}>Büdcə köməkçisi</button><button onClick={registerCompany}>Şirkət kimi qoşul</button><button onClick={() => go("contact")}>Bizimlə əlaqə</button><ContactLinks /></div><small>© {new Date().getFullYear()} Florè · Bakı</small></footer>; }
