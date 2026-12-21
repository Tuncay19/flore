import { statusLabels } from "../orderStatus";
import PreparationDetails from "./PreparationDetails";
import { usePanelTab } from "./usePanelTab";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Crown,
  Flower2,
  Gem,
  Heart,
  LayoutDashboard,
  LogOut,
  PackageCheck,
  PenLine,
  Save,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  TrendingUp,
  UserRound,
  X,
} from "lucide-react";

import { useAuth } from "../Auth";
import { useFavorites } from "../favorites";
import { useAllFlowers } from "../stores";
import { api, ApiError, type OrderOut, type User as AuthUser } from "../api";
import { counted } from "../locale";
import { errorMessage, useLang } from "../i18n";
import { useLoyalty, type Tier } from "../loyalty";

const panelTabs = ["overview", "orders", "favorites", "profile", "loyalty"] as const;
type Tab = typeof panelTabs[number];
type Notice = { tone: "success" | "error"; text: string } | null;

const fallbackTiers: Tier[] = [
  { code: "silver", name: "SILVER", min_spent: 0, discount_percent: 2 },
  { code: "gold", name: "GOLD", min_spent: 300.01, discount_percent: 5 },
  { code: "platinum", name: "PLATINUM", min_spent: 650.01, discount_percent: 10 },
  { code: "diamond", name: "DIAMOND", min_spent: 1000.01, discount_percent: 15 },
];

const tabs = [
  { id: "overview" as Tab, label: "Ümumi baxış", icon: LayoutDashboard },
  { id: "orders" as Tab, label: "Sifarişlərim", icon: ShoppingBag },
  { id: "favorites" as Tab, label: "Sevimlilərim", icon: Heart },
  { id: "loyalty" as Tab, label: "Loyallıq statusum", icon: Crown },
  { id: "profile" as Tab, label: "Profil məlumatları", icon: UserRound },
];

const tierIcons: Record<string, typeof Star> = {
  silver: Star,
  gold: Award,
  platinum: Crown,
  diamond: Gem,
};


function amount(value: number) {
  const safeValue = Number.isFinite(Number(value)) ? Number(value) : 0;
  return `${safeValue.toFixed(2).replace(/\.00$/, "")} AZN`;
}

function initials(name?: string | null) {
  return (name || "Florè").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("az-AZ");
}

function orderDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Tarix göstərilməyib" : date.toLocaleDateString("en-GB", { timeZone: "Asia/Baku" });
}

export default function UserDashboard({
  onBack, onCatalog, onRecipients,
  initialTab = "overview",
}: {
  onBack: () => void;
  onCatalog: () => void;
  onRecipients: () => void;
  initialTab?: Tab;
}) {
  const { user, token, logout, updateUser, openAuth } = useAuth();
  const { t, lang } = useLang();
  const flowers = useAllFlowers();
  const { ids, toggle, loading: favoritesLoading } = useFavorites();

  const [activeTab, setActiveTab] = usePanelTab<Tab>(panelTabs, initialTab);
  const [orders, setOrders] = useState<OrderOut[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const [ordersReload, setOrdersReload] = useState(0);
  const { data: loyalty, loading: loyaltyLoading } = useLoyalty(ordersReload);
  const [cancellingOrder, setCancellingOrder] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState(user?.full_name || "");
  const [profilePhone, setProfilePhone] = useState(user?.phone || "");
  const [profileAddress, setProfileAddress] = useState(user?.address || "");
  const [profileBirth, setProfileBirth] = useState(user?.birth_date || "");
  const [profileBusy, setProfileBusy] = useState(false);

  const favoriteFlowers = useMemo(() => flowers.filter((flower) => ids.has(flower.id)), [flowers, ids]);
  const profileEmail = user?.email || "";
  const firstName = user?.full_name?.trim().split(/\s+/)[0] || "dost";
  const currentTab = tabs.find((tab) => tab.id === activeTab) || tabs[0];

  // Auth məlumatı token yoxlanandan sonra gələ bilər; profil forması da həmin anda yenilənir.
  useEffect(() => {
    setProfileName(user?.full_name || "");
    setProfilePhone(user?.phone || "");
    setProfileAddress(user?.address || "");
    setProfileBirth(user?.birth_date || "");
    setEditingProfile(false);
  }, [user]);

  useEffect(() => {
    let active = true;
    if (!token) {
      setOrders([]);
      setOrdersLoading(false);
      setOrdersError("");
      return () => { active = false; };
    }

    setOrdersLoading(true);
    setOrdersError("");
    api<OrderOut[]>("/orders", { token })
      .then((data) => { if (active) setOrders(data); })
      .catch((error) => { if (active) setOrdersError(errorMessage(error, t)); })
      .finally(() => { if (active) setOrdersLoading(false); });

    return () => { active = false; };
  }, [token, t, ordersReload, activeTab]);

  const tiers = loyalty?.tiers?.length ? loyalty.tiers : fallbackTiers;
  const currentLevel = tiers.find(level => level.code === (loyalty?.level || user?.loyalty_level)?.toLowerCase()) || tiers[0];
  const spentFromOrders = orders.filter((order) => ["completed", "delivered"].includes(order.status)).reduce((sum, order) => sum + Number(order.subtotal || 0), 0);
  const totalSpent = loyalty ? loyalty.completed_spend_minor / 100 : spentFromOrders;
  const nextLevel = tiers.find((level) => level.min_spent > currentLevel.min_spent) ?? null;
  const progress = (nextLevel ? Math.min(100, Math.max(0, ((totalSpent - currentLevel.min_spent) / (nextLevel.min_spent - currentLevel.min_spent)) * 100)) : 100);
  const remaining = (nextLevel ? Math.max(0, nextLevel.min_spent - totalSpent) : 0);
  const CurrentTierIcon = tierIcons[currentLevel.code] || Star;

  function showNotice(nextNotice: Notice) {
    setNotice(nextNotice);
    if (nextNotice?.tone === "success") window.setTimeout(() => setNotice(null), 4200);
  }

  function cancelProfileEdit() {
    setProfileName(user?.full_name || "");
    setProfilePhone(user?.phone || "");
    setProfileAddress(user?.address || "");
    setProfileBirth(user?.birth_date || "");
    setEditingProfile(false);
    setNotice(null);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;

    const cleanName = profileName.trim();
    if (cleanName.length < 2) {
      showNotice({ tone: "error", text: "Ad və soyad ən azı 2 simvol olmalıdır." });
      return;
    }

    setProfileBusy(true);
    setNotice(null);
    try {
      const updated = await api<AuthUser>("/auth/me", {
        method: "PATCH",
        token,
        body: {
          full_name: cleanName,
          phone: profilePhone.trim(),
          address: profileAddress.trim(),
          birth_date: profileBirth || null,
        },
      });
      updateUser(updated);
      setProfileName(updated.full_name);
      setProfilePhone(updated.phone || "");
      setProfileAddress(updated.address || "");
      setProfileBirth(updated.birth_date || "");
      setEditingProfile(false);
      showNotice({ tone: "success", text: "Profil məlumatları yeniləndi." });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) logout();
      showNotice({ tone: "error", text: errorMessage(error, t) });
    } finally {
      setProfileBusy(false);
    }
  }

  async function cancelOrder(order: OrderOut) {
    if (!token || !["new", "request"].includes(order.status) || cancellingOrder !== null) return;
    const question = { az: "Sifarişi ləğv etmək istəyirsiniz?", ru: "Отменить заказ?", en: "Cancel this order?" };
    if (!window.confirm(`№${order.id} · ${question[lang]}`)) return;
    setCancellingOrder(order.id);
    setNotice(null);
    try {
      const updated = await api<OrderOut>(`/orders/${order.id}/cancel`, { method: "POST", token });
      setOrders((previous) => previous.map((item) => item.id === order.id ? updated : item));
      showNotice({ tone: "success", text: `№${order.id} · ${{ az: "Sifariş ləğv edildi.", ru: "Заказ отменён.", en: "Order cancelled." }[lang]}` });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) logout();
      showNotice({ tone: "error", text: errorMessage(error, t) });
    } finally {
      setCancellingOrder(null);
    }
  }

  if (!user) {
    return (
      <div className="user-dashboard user-dashboard--guest">
        <section className="user-guest-card">
          <button className="user-back-link" onClick={onBack}><ArrowLeft size={17} /> Mağazaya qayıt</button>
          <div className="user-guest-flower" aria-hidden="true"><Flower2 size={34} strokeWidth={1.2} /></div>
          <p className="user-eyebrow">ŞƏXSİ KABİNET</p>
          <h1>Şəxsi<br /><em>kabinet</em></h1>
          <p>Sifarişlərinizi və sevimli güllərinizi görmək üçün hesabınıza daxil olun.</p>
          <button className="user-primary-button" onClick={() => openAuth()}>Daxil ol <ArrowRight size={17} /></button>
        </section>
      </div>
    );
  }

  return (
    <div className="user-dashboard">
      <aside className="user-sidebar">
        <button className="user-sidebar-back" onClick={onBack}><ArrowLeft size={16} /> Mağazaya qayıt</button>
        <button className="user-brand" onClick={onBack} aria-label="Florè mağazasına qayıt">Florè<span>.</span></button>
        <p className="user-sidebar-kicker">ŞƏXSİ KABİNET</p>

        <div className="user-identity">
          <span className="user-avatar" aria-hidden="true">{initials(user.full_name)}</span>
          <span className="user-identity-copy"><strong>{user.full_name}</strong><small>{user.email}</small></span>
        </div>

        <nav className="user-nav" aria-label="Hesab bölmələri">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                className={activeTab === tab.id ? "active" : ""}
                onClick={() => { setActiveTab(tab.id); setNotice(null); }}
                aria-current={activeTab === tab.id ? "page" : undefined}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{tab.label}</span>
                {tab.id === "favorites" && ids.size > 0 && <b>{ids.size}</b>}
              </button>
            );
          })}
          <button type="button" onClick={onRecipients}><Heart size={17}/><span>Alıcılar</span></button>
        </nav>

        <div className="user-sidebar-bottom">
          <div className="user-sidebar-tier"><CurrentTierIcon size={17} /><span><small>Florè statusunuz</small><strong>{currentLevel.name}</strong></span><b>{currentLevel.discount_percent}%</b></div>
          <button className="user-logout" onClick={() => { logout(); onBack(); }}><LogOut size={17} /> Hesabdan çıx</button>
        </div>
      </aside>

      <main className="user-content">
        <div className="user-topbar">
          <div className="user-breadcrumb"><span>Florè</span><ChevronRight size={14} /><span>Hesabım</span><ChevronRight size={14} /><strong>{currentTab.label}</strong></div>
          <div className="user-privacy"><ShieldCheck size={15} /> Şəxsi hesab</div>
        </div>

        <header className="user-page-heading">
          <div>
            <p className="user-eyebrow">FLORÈ · ŞƏXSİ HESAB</p>
            <h1>{activeTab === "overview" ? <>Salam, <em>{firstName}.</em></> : currentTab.label}</h1>
            <p>{activeTab === "overview" ? "Sifarişləriniz, sevimliləriniz və endirim səviyyəniz." : tabDescription(activeTab)}</p>
          </div>
          <button className="user-heading-back" onClick={onBack}><ShoppingBag size={16} /> Mağazaya bax</button>
        </header>

        {notice && <div className={`user-notice ${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"} aria-live="polite">{notice.tone === "success" ? <Check size={17} /> : <X size={17} />}{notice.text}</div>}

        {activeTab === "overview" && (
          <div className="user-overview">
            <section className="user-welcome">
              <div className="user-welcome-copy">
                <p className="user-eyebrow">FLORÈ · HESABIM</p>
                <h2>Sifarişlər və<br /><em>sevimli güllər</em></h2>
                <p>Son sifarişinizi izləyin və ya kataloqdan yeni güllər seçin.</p>
                <div className="user-welcome-actions">
                  <button className="user-primary-button" onClick={() => setActiveTab("orders")}>Sifarişlərim <ArrowRight size={16} /></button>
                  <button className="user-text-button" onClick={onCatalog}>Kataloqa bax</button>
                </div>
              </div>
              <div className="user-welcome-art" aria-hidden="true"><span className="user-welcome-orbit">FLORÈ · BAKI</span><Flower2 size={112} strokeWidth={0.8} /><i /><b /></div>
            </section>

            <div className="user-stat-grid">
              <article className="user-stat-card"><span className="user-stat-icon"><PackageCheck size={19} /></span><small>Sifariş sayı</small><strong>{orders.length}</strong><button onClick={() => setActiveTab("orders")}>Sifarişlərə bax <ArrowRight size={14} /></button></article>
              <article className="user-stat-card"><span className="user-stat-icon"><Heart size={19} /></span><small>Sevimli güllər</small><strong>{ids.size}</strong><button onClick={() => setActiveTab("favorites")}>Sevimliləri aç <ArrowRight size={14} /></button></article>
              <article className="user-stat-card"><span className="user-stat-icon"><TrendingUp size={19} /></span><small>Ümumi alış</small><strong>{amount(totalSpent)}</strong><button onClick={() => setActiveTab("loyalty")}>Statusa bax <ArrowRight size={14} /></button></article>
            </div>

            <div className="user-overview-columns">
              <section className="user-panel user-recent-panel">
                <div className="user-panel-heading"><div><p className="user-eyebrow">SİFARİŞ TARİXÇƏSİ</p><h2>Son sifarişlər</h2></div><button className="user-inline-link" onClick={() => setActiveTab("orders")}>Hamısına bax <ArrowRight size={15} /></button></div>
                {ordersLoading ? <div className="user-empty-state compact"><span className="user-skeleton" /><p>Sifarişlər yüklənir…</p></div> : ordersError ? <div className="user-empty-state compact"><p>{ordersError}</p><button className="user-inline-link" onClick={() => setOrdersReload((value) => value + 1)}>Yenidən yoxla <ArrowRight size={15} /></button></div> : orders.length ? <div className="user-recent-list">{orders.slice(0, 3).map((order) => <OrderRow key={order.id} order={order} />)}</div> : <div className="user-empty-state compact"><ShoppingBag size={24} /><p>İlk sifarişiniz burada görünəcək.</p><button className="user-inline-link" onClick={onCatalog}>Kataloqa keç <ArrowRight size={15} /></button></div>}
              </section>

              <section className="user-panel user-next-tier-panel">
                <div className="user-panel-heading"><div><p className="user-eyebrow">LOYALLIQ PROQRAMI</p><h2>Növbəti status</h2></div><span className="user-tier-mini"><CurrentTierIcon size={17} /> {currentLevel.name}</span></div>
                {loyaltyLoading ? <p className="user-muted">Status məlumatı yüklənir…</p> : nextLevel ? <><div className="user-tier-line"><span>{currentLevel.name}</span><span>{nextLevel.name}</span></div><div className="user-progress-track" role="progressbar" aria-label={`${nextLevel.name} statusuna irəliləyiş`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><span style={{ width: `${progress}%` }} /></div><p className="user-progress-note"><strong>{amount(remaining)}</strong> alış etdikdə {nextLevel.name} statusu və {nextLevel.discount_percent}% endirim.</p></> : <p className="user-progress-note">Ən yüksək status aktivdir — {currentLevel.discount_percent}%</p>}
                <button className="user-inline-link" onClick={() => setActiveTab("loyalty")}>Bütün statusları gör <ArrowRight size={15} /></button>
              </section>
            </div>

            {favoriteFlowers.length > 0 && <section className="user-panel user-favorite-preview"><div className="user-panel-heading"><div><p className="user-eyebrow">SEVİMLİLƏR</p><h2>Sevimli gülləriniz</h2></div><button className="user-inline-link" onClick={() => setActiveTab("favorites")}>Hamısına bax <ArrowRight size={15} /></button></div><div className="user-favorite-strip">{favoriteFlowers.slice(0, 4).map((flower) => <button key={flower.id} className="user-favorite-chip" onClick={() => setActiveTab("favorites")}><img src={flower.image} alt="" loading="lazy" /><span>{flower.name}</span><strong>{amount(flower.price)}</strong></button>)}</div></section>}
          </div>
        )}

        {activeTab === "orders" && (
          <section className="user-panel user-orders-panel">
            <div className="user-panel-heading"><div><p className="user-eyebrow">SİFARİŞLƏR</p><h2>Sifariş tarixçəsi</h2><button type="button" className="user-inline-link" disabled={ordersLoading} onClick={() => setOrdersReload(value => value + 1)}>Yenilə</button><p className="user-muted">Güllər, çatdırılma və yekun məbləğ</p></div><span className="user-count-pill">{counted(orders.length, lang, "order")}</span></div>
            {ordersLoading ? <div className="user-empty-state"><Clock3 size={25} /><p>Sifarişlər yüklənir…</p></div> : ordersError ? <div className="user-empty-state"><p>{ordersError}</p><button className="user-primary-button" onClick={() => setOrdersReload((value) => value + 1)}>Yenidən yoxla</button></div> : orders.length ? <div className="user-orders-list">{orders.map((order) => <article className="user-order-card" key={order.id}><div className="user-order-heading"><div><span className="user-order-number">SİFARİŞ №{order.id}</span><p>{orderDate(order.created_at)}</p></div><span className={`user-order-status ${order.status}`}>{order.status === "delivered" || order.status === "completed" ? <Check size={14} /> : <Clock3 size={14} />}{statusLabels[order.status] || "Yenilənir"}</span></div>{order.items?.length ? <ul className="user-order-items">{order.items.map((item, index) => <li key={`${item.product_id ?? item.name}-${index}`}><span>{item.name} <small>× {item.quantity}</small></span><strong>{amount(item.unit_price * item.quantity)}</strong></li>)}</ul> : <p className="user-order-fallback">Sifarişin məhsul siyahısı yüklənməyib.</p>}<PreparationDetails order={order}/><div className="user-order-footer"><div>
                {order.subtotal != null && <small>Güllər · {amount(order.subtotal)}</small>}
                {order.delivery_minor != null && <small>Çatdırılma · {amount(order.delivery_minor/100)}</small>}{order.discount > 0 && <small>Loyallıq endirimi: −{amount(order.discount)}</small>}<strong>Yekun məbləğ <b>{amount(order.total)}</b></strong></div>{["new", "request"].includes(order.status) && <button className="user-cancel-order" onClick={() => cancelOrder(order)} disabled={cancellingOrder !== null}>{cancellingOrder === order.id ? "Ləğv edilir…" : "Sifarişi ləğv et"}</button>}</div></article>)}</div> : <div className="user-empty-state"><span className="user-empty-flower"><Flower2 size={29} /></span><h3>Hələ sifarişiniz yoxdur</h3><p>İlk sifariş üçün kataloqdan gülləri və sayını seçin.</p><button className="user-primary-button" onClick={onCatalog}>Kataloqa bax <ArrowRight size={16} /></button></div>}
          </section>
        )}

        {activeTab === "favorites" && (
          <section className="user-panel user-favorites-panel"><div className="user-panel-heading"><div><p className="user-eyebrow">SƏNİN SEÇİMLƏRİN</p><h2>Sevimli gülləriniz</h2><p className="user-muted">Siyahıdan çıxarmaq üçün ürək işarəsinə toxunun.</p></div><span className="user-count-pill">{ids.size} gül</span></div>{favoritesLoading ? <div className="user-empty-state"><Clock3 size={25} /><p>Sevimlilər yüklənir…</p></div> : favoriteFlowers.length ? <div className="user-favorites-grid">{favoriteFlowers.map((flower) => <article className="user-favorite-card" key={flower.id}><img src={flower.image} alt={flower.name} loading="lazy" /><div className="user-favorite-info"><p className="user-eyebrow">FLORÈ KATALOQU</p><h3>{flower.name}</h3><strong>{amount(flower.price)}</strong></div><button onClick={() => toggle(flower.id)} aria-label={`${flower.name} gülünü sevimlilərdən sil`} title="Sevimlilərdən sil"><Trash2 size={16} /></button></article>)}</div> : <div className="user-empty-state"><span className="user-empty-flower"><Heart size={26} /></span><h3>Sevimlilər siyahısı boşdur</h3><p>Gülü yadda saxlamaq üçün şəklin üzərindəki ürəyə toxunun.</p><button className="user-primary-button" onClick={onCatalog}>Kataloqa bax <ArrowRight size={16} /></button></div>}</section>
        )}

        {activeTab === "loyalty" && (
          <section className="user-loyalty-view"><article className="user-loyalty-card"><div className="user-loyalty-card-main"><p className="user-eyebrow">FLORÈ LOYALLIQ PROQRAMI</p><span className="user-loyalty-icon"><CurrentTierIcon size={30} strokeWidth={1.4} /></span><h2>{currentLevel.name}</h2><p>Çatdırılmış sifarişlər üzrə güllərin ümumi dəyəri artdıqca endirim faiziniz yüksəlir.</p><div className="user-loyalty-card-foot"><span>{user.full_name}</span><span>{currentLevel.discount_percent}% ENDİRİM</span></div></div><div className="user-loyalty-summary"><div><small>İndiyədək alış</small><strong>{amount(totalSpent)}</strong></div><div><small>Aktiv endirim</small><strong>{currentLevel.discount_percent}%</strong></div>{nextLevel ? <div><small>Növbəti status</small><strong>{nextLevel.name}</strong><p>{amount(remaining)} qalıb</p></div> : <div><small>Növbəti status</small><strong>Ən yüksək</strong><p>Diamond səviyyəsindəsən</p></div>}</div></article>
            <section className="user-panel user-tier-list"><div className="user-panel-heading"><div><p className="user-eyebrow">SƏVİYYƏLƏR</p><h2>Florè status pillələri</h2></div><BadgeCheck size={22} /></div>{tiers.map((tier) => { const Icon = tierIcons[tier.code] || Star; const reached = totalSpent >= tier.min_spent; const active = tier.code === currentLevel.code; return <article key={tier.code} className={`user-tier-row ${active ? "active" : ""} ${reached ? "reached" : ""}`}><span className="user-tier-row-icon"><Icon size={20} /></span><span className="user-tier-row-name"><strong>{tier.name}</strong><small>{tier.min_spent === 0 ? "Hesab açıldıqda" : <>{amount(tier.min_spent)} <span>alışdan</span></>}</small></span><b>{tier.discount_percent}%</b><span className="user-tier-row-state">{active ? "Hazırkı status" : reached ? "Qazanılıb" : "Növbəti"}</span></article>; })}</section>
          </section>
        )}

        {activeTab === "profile" && (
          <div className="user-profile-layout">
            <section className="user-profile-card"><div className="user-profile-card-heading"><span className="user-avatar large">{initials(user.full_name)}</span><div><p className="user-eyebrow">FLORÈ HESAB SAHİBİ</p><h2>{user.full_name}</h2><span>{user.email}</span></div></div><div className="user-profile-divider" /><div className="user-profile-note"><ShieldCheck size={18} /><p>Sifariş zamanı adınız, telefonunuz və ünvanınız avtomatik doldurulur.</p></div><div className="user-profile-note"><CalendarDays size={18} /><p>Doğum tarixini qeyd etmək məcburi deyil.</p></div></section>

            <section className="user-panel user-profile-form-panel"><div className="user-panel-heading"><div><p className="user-eyebrow">HESAB MƏLUMATLARI</p><h2>{editingProfile ? "Məlumatları redaktə et" : "Şəxsi məlumatlar"}</h2><p className="user-muted">Giriş üçün istifadə olunan e-poçt ünvanı dəyişdirilmir.</p></div>{!editingProfile && <button className="user-secondary-button" onClick={() => { setNotice(null); setEditingProfile(true); }}><PenLine size={15} /> Redaktə et</button>}</div>
              {editingProfile ? <form className="user-profile-form" onSubmit={saveProfile}>
                <label>Ad, soyad<input autoComplete="name" name="full_name" value={profileName} onChange={(event) => setProfileName(event.target.value)} required minLength={2} maxLength={100} /></label>
                <label>E-poçt ünvanı<span className="user-readonly-field"><input type="email" autoComplete="email" value={profileEmail} readOnly aria-describedby="email-help" /><ShieldCheck size={16} /></span><small id="email-help">Təhlükəsizlik üçün e-poçt dəyişdirilmir.</small></label>
                <label>Telefon nömrəsi<input autoComplete="tel" name="phone" type="tel" value={profilePhone} onChange={(event) => setProfilePhone(event.target.value)} placeholder="+994 50 000 00 00" maxLength={30} /></label>
                <label>Çatdırılma ünvanı<textarea autoComplete="street-address" name="address" value={profileAddress} onChange={(event) => setProfileAddress(event.target.value)} placeholder="Şəhər, küçə, bina və mənzil" rows={3} maxLength={240} /></label>
                <label>Doğum tarixi<input name="birth_date" type="date" value={profileBirth} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setProfileBirth(event.target.value)} /></label>
                <div className="user-profile-actions"><button className="user-primary-button" type="submit" disabled={profileBusy}>{profileBusy ? <><Clock3 size={16} /> Yadda saxlanılır…</> : <><Save size={16} /> Dəyişiklikləri saxla</>}</button><button className="user-cancel-edit" type="button" onClick={cancelProfileEdit} disabled={profileBusy}>Ləğv et</button></div>
              </form> : <div className="user-profile-details"><ProfileDetail label="Ad, soyad" value={user.full_name} /><ProfileDetail label="E-poçt" value={profileEmail} /><ProfileDetail label="Telefon" value={user.phone || "Əlavə edilməyib"} /><ProfileDetail label="Çatdırılma ünvanı" value={user.address || "Əlavə edilməyib"} /><ProfileDetail label="Doğum tarixi" value={user.birth_date ? orderDate(user.birth_date) : "Əlavə edilməyib"} /></div>}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

function tabDescription(tab: Tab) {
  const descriptions: Record<Tab, string> = {
    overview: "Sifarişləriniz, sevimliləriniz və endirim səviyyəniz.",
    orders: "Hər sifarişin tərkibinə, qiymətinə və çatdırılma mərhələsinə baxın.",
    favorites: "Kataloqda yadda saxladığınız gülləri buradan idarə edin.",
    profile: "Əlaqə məlumatlarınızı və çatdırılma ünvanını yeniləyin.",
    loyalty: "Hazırkı endiriminizə və növbəti səviyyəyə qalan məbləğə baxın.",
  };
  return descriptions[tab];
}

function ProfileDetail({ label, value }: { label: string; value: string }) {
  return <div className="user-profile-detail"><span>{label}</span><strong>{value}</strong></div>;
}

function OrderRow({ order }: { order: OrderOut }) {
  return <article className="user-recent-order"><span className={`user-order-dot ${order.status}`}><PackageCheck size={16} /></span><span className="user-recent-order-main"><strong>Sifariş №{order.id}</strong><small>{orderDate(order.created_at)}</small></span><span className={`user-order-status ${order.status}`}>{statusLabels[order.status] || "Yenilənir"}</span><strong className="user-recent-amount">{amount(order.total)}</strong></article>;
}
