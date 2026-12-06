
import { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard,
  ShoppingBag,
  Heart,
  User,
  LogOut,
  Trash2,
  Crown,
  Award,
  Gem,
  Star,
  TrendingUp,
} from "lucide-react";

import { useAuth } from "../Auth";
import { useFavorites } from "../favorites";
import { useCatalog } from "../catalog";
import { api, ApiError, type OrderOut, type User as AuthUser } from "../api";
import { errorMessage, useLang } from "../i18n";
import { useLoyalty } from "../loyalty";
import { OrderProgress, OrderStatusBadge } from "../components/OrderStatus";

type Tab = "overview" | "orders" | "favorites" | "profile" | "loyalty";

const loyaltyLevels = [
  { name: "SILVER", min: 0, discount: 2, icon: Star, color: "#9299A5" },
  { name: "GOLD", min: 300, discount: 5, icon: Award, color: "#C69A35" },
  { name: "PLATINUM", min: 650, discount: 10, icon: Crown, color: "#747F91" },
  { name: "DIAMOND", min: 1000, discount: 15, icon: Gem, color: "#58A6C5" },
];

export default function UserDashboard({
  onBack,
  initialTab = "overview",
}: {
  onBack: () => void;
  initialTab?: Tab;
}) {
  const [activeTab, setActiveTab] = useState<Tab>(initialTab);

  const { user, token, logout, updateUser } = useAuth();
  const { t } = useLang();
  const { data: loyalty, reload: reloadLoyalty } = useLoyalty();
  const { flowers } = useCatalog();

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState(user?.full_name || "");
  const profileEmail = user?.email || "";
  const [profilePhone, setProfilePhone] = useState(user?.phone || "");
  const [profileAddress, setProfileAddress] = useState(user?.address || "");
  const [profileBirth, setProfileBirth] = useState(user?.birth_date || "");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState("");

  const { ids, toggle, loading } = useFavorites();

  const [orders, setOrders] = useState<OrderOut[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const favoriteFlowers = flowers.filter((flower) =>
    ids.has(flower.id)
  );

  useEffect(() => {
    if (!token) {
      setOrders([]);
      return;
    }

    setOrdersLoading(true);

    api<OrderOut[]>("/orders", { token })
      .then(setOrders)
      .catch(() => setOrders([]))
      .finally(() => setOrdersLoading(false));
  }, [token]);

  // Müştəri öz sifarişini ləğv edir (yalnız "Qəbul edildi" statusunda; qaydanı backend də yoxlayır)
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [cancelError, setCancelError] = useState<{ id: number; message: string } | null>(null);

  async function cancelOrder(id: number) {
    if (!token) return;
    if (!window.confirm("Sifarişi ləğv etmək istəyirsiniz?")) return;

    setCancellingId(id);
    setCancelError(null);

    try {
      const updated = await api<OrderOut>(`/orders/${id}/cancel`, {
        method: "POST",
        token,
      });

      setOrders((previous) => previous.map((o) => (o.id === id ? updated : o)));
      reloadLoyalty(); // ləğv olunan sifariş ümumi alışa sayılmır, status dəyişə bilər
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) logout();
      setCancelError({ id, message: errorMessage(err, t) });
      // status artıq dəyişmiş ola bilər (məs. "Hazırlanır"), siyahı yenilənir
      api<OrderOut[]>("/orders", { token })
        .then(setOrders)
        .catch(() => {});
    } finally {
      setCancellingId(null);
    }
  }

  // "Sifarişlərim" açıq olanda statuslar (hazırlanır, yoldadır...) hər 20 saniyədən bir yenilənir
  useEffect(() => {
    if (activeTab !== "orders" || !token) return;

    const timer = setInterval(() => {
      api<OrderOut[]>("/orders", { token })
        .then(setOrders)
        .catch(() => {});
    }, 20000);

    return () => clearInterval(timer);
  }, [activeTab, token]);

  // Ümumi alış və status serverdən gəlir (GET /loyalty/me). Server hələ cavab verməyibsə,
  // sifarişlərin cəmindən hesablanır.
  const totalSpent = useMemo(
    () =>
      loyalty
        ? loyalty.total_spent
        : orders.reduce((sum, order) => sum + Number(order.total || 0), 0),
    [loyalty, orders]
  );

  // İstifadəçinin statusu
  const currentLevelIndex = loyalty
    ? Math.max(
        0,
        loyaltyLevels.findIndex(
          (level) => level.name.toLowerCase() === loyalty.level.code
        )
      )
    : loyaltyLevels.reduce(
        (current, level, index) =>
          totalSpent >= level.min ? index : current,
        0
      );

  const currentLevel = loyaltyLevels[currentLevelIndex];
  const nextLevel = loyaltyLevels[currentLevelIndex + 1];
  const CurrentIcon = currentLevel.icon;

  const progress = nextLevel
    ? Math.min(
        100,
        Math.max(
          0,
          ((totalSpent - currentLevel.min) /
            (nextLevel.min - currentLevel.min)) *
            100
        )
      )
    : 100;

  const remaining = nextLevel
    ? Math.max(0, nextLevel.min - totalSpent)
    : 0;

  async function saveProfile() {
    if (!token) return;

    setProfileBusy(true);
    setProfileMsg("");

    try {
      const updated = await api<AuthUser>("/auth/me", {
        method: "PATCH",
        token,
        body: {
          full_name: profileName,
          phone: profilePhone,
          address: profileAddress,
          birth_date: profileBirth || null,
        },
      });

      updateUser(updated);
      setProfileName(updated.full_name);
      setProfilePhone(updated.phone || "");
      setProfileAddress(updated.address || "");
      setProfileBirth(updated.birth_date || "");
      setEditingProfile(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) logout();
      setProfileMsg(errorMessage(err, t));
    } finally {
      setProfileBusy(false);
    }
  }

  const tabs = [
    { id: "overview" as Tab, label: "Ümumi baxış", icon: LayoutDashboard },
    { id: "orders" as Tab, label: "Sifarişlərim", icon: ShoppingBag },
    { id: "favorites" as Tab, label: "Sevimlilərim", icon: Heart },
    { id: "loyalty" as Tab, label: "Loyallıq statusum", icon: Crown },
    { id: "profile" as Tab, label: "Profilim", icon: User },
  ];

  return (
    <div className="user-dashboard">
      <aside className="user-sidebar">
        <button onClick={onBack}>
          <ShoppingBag size={19} />
          Mağazaya qayıt
        </button>

        <h2>Florè</h2>
        <p>MY ACCOUNT</p>

        <nav>
          {tabs.map((tab) => {
            const Icon = tab.icon;

            return (
              <button
                key={tab.id}
                className={activeTab === tab.id ? "active" : ""}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={19} />
                {tab.label}
              </button>
            );
          })}
        </nav>

        <button className="user-logout" onClick={logout}>
          <LogOut size={19} />
          Çıxış
        </button>
      </aside>

      <main className="user-content">
        <header>
          Xoş gəlmisiniz, {user?.full_name || "İstifadəçi"}!
        </header>

        <p className="admin-eyebrow">ŞƏXSİ HESAB</p>

        <h1>{tabs.find((tab) => tab.id === activeTab)?.label}</h1>

        {activeTab === "overview" && (
          <section className="user-welcome">
            <h2>Florè dünyasına xoş gəlmisiniz!</h2>
            <p>
              Sifarişlərinizi, sevimli məhsullarınızı,
              loyallıq statusunuzu və şəxsi məlumatlarınızı
              buradan idarə edə bilərsiniz.
            </p>

            <button onClick={() => setActiveTab("orders")}>
              Sifarişlərimə bax
            </button>

            <button
              className="loyalty-overview-button"
              onClick={() => setActiveTab("loyalty")}
            >
              Loyallıq statusuma bax
            </button>
          </section>
        )}

        {activeTab === "loyalty" && (
          <section className="loyalty-section">
            <div className="loyalty-main-card">
              <div className="loyalty-card-top">
                <div>
                  <p>FLORÈ LOYALLIQ PROQRAMI</p>
                  <h2>{currentLevel.name}</h2>
                  <span>{currentLevel.discount}% ENDİRİM</span>
                </div>

                <div
                  className="loyalty-big-icon"
                  style={{ color: currentLevel.color }}
                >
                  <CurrentIcon size={65} strokeWidth={1.3} />
                </div>
              </div>

              <div className="loyalty-card-bottom">
                <span>{user?.full_name || "Florè üzvü"}</span>
                <span>FLORÈ MEMBER</span>
              </div>
            </div>

            <div className="loyalty-info-grid">
              <article className="loyalty-info-card">
                <TrendingUp size={25} />
                <p>Ümumi alış məbləği</p>
                <h3>{totalSpent.toFixed(2)} AZN</h3>
              </article>

              <article className="loyalty-info-card">
                <Crown size={25} />
                <p>Hazırkı status</p>
                <h3>{currentLevel.name}</h3>
              </article>

              <article className="loyalty-info-card">
                <Star size={25} />
                <p>Endirim faizi</p>
                <h3>{currentLevel.discount}%</h3>
              </article>
            </div>

            <div className="loyalty-progress-card">
              <h2>Status irəliləyişi</h2>

              {nextLevel ? (
                <>
                  <div className="loyalty-progress-heading">
                    <span>{currentLevel.name}</span>
                    <span>{nextLevel.name}</span>
                  </div>

                  <div className="loyalty-progress-track">
                    <div
                      className="loyalty-progress-fill"
                      style={{ width: `${progress}%` }}
                    />
                  </div>

                  <p>
                    <strong>{remaining.toFixed(2)} AZN</strong> daha
                    alış edərək {nextLevel.name} statusuna çatın!
                  </p>
                </>
              ) : (
                <p>
                  Təbriklər! Siz ən yüksək status olan DIAMOND
                  səviyyəsinə çatmısınız.
                </p>
              )}
            </div>

            <div className="loyalty-levels">
              <h2>Florè status səviyyələri</h2>

              <div className="loyalty-level-list">
                {loyaltyLevels.map((level, index) => {
                  const Icon = level.icon;
                  const reached = totalSpent >= level.min;

                  return (
                    <article
                      key={level.name}
                      className={`loyalty-level-item ${
                        reached ? "reached" : ""
                      }`}
                    >
                      <div
                        className="loyalty-level-icon"
                        style={{ color: level.color }}
                      >
                        <Icon size={30} />
                      </div>

                      <div className="loyalty-level-details">
                        <h3>{level.name}</h3>
                        <p>
                          {level.min === 0
                            ? "Qeydiyyatdan sonra"
                            : `${level.min} AZN alış məbləğindən`}
                        </p>
                      </div>

                      <strong>{level.discount}%</strong>

                      {reached && (
                        <span className="loyalty-reached-label">
                          Aktiv
                        </span>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {activeTab === "orders" && (
          <section className="user-section">
            <ShoppingBag size={30} />
            <h2>Sifarişlərim</h2>

            {ordersLoading ? (
              <p>Sifarişlər yüklənir...</p>
            ) : orders.length === 0 ? (
              <p>Hələ sifarişiniz yoxdur.</p>
            ) : (
              <div className="user-orders-list">
                {orders.map((order) => (
                  <article className="user-order-card ord-card" key={order.id}>
                    <div className="ord-head">
                      <h3>Sifariş №{order.id}</h3>
                      <OrderStatusBadge status={order.status} />
                    </div>

                    <OrderProgress status={order.status} />

                    <ul className="ord-items">
                      {(order.items ?? []).map((item, i) => (
                        <li key={i}>
                          <span>
                            {item.quantity}× {item.name}
                          </span>
                          <b>{(item.unit_price * item.quantity).toFixed(2)} AZN</b>
                        </li>
                      ))}
                    </ul>

                    {order.discount > 0 && (
                      <p className="ord-meta">
                        Endirim ({order.loyalty_level?.toUpperCase()}{" "}
                        {order.discount_percent}%): −{order.discount} AZN
                      </p>
                    )}
                    <p>
                      <strong>Cəmi: {order.total} AZN</strong>
                    </p>
                    <p className="ord-meta">
                      {new Date(order.created_at).toLocaleString("az-AZ", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                      {order.address ? ` · ${order.address}` : ""}
                    </p>

                    {order.status === "new" && (
                      <div className="ord-actions">
                        <button
                          className="ord-cancel"
                          onClick={() => cancelOrder(order.id)}
                          disabled={cancellingId === order.id}
                        >
                          {cancellingId === order.id ? "Ləğv edilir..." : "Sifarişi ləğv et"}
                        </button>
                      </div>
                    )}

                    {cancelError?.id === order.id && (
                      <p className="ord-meta" role="alert">
                        {cancelError.message}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "favorites" && (
          <section className="user-section">
            <Heart size={30} />
            <h2>Sevimli güllərim</h2>

            {loading ? (
              <p>Yüklənir...</p>
            ) : favoriteFlowers.length === 0 ? (
              <p>Hələ sevimlilərinizə gül əlavə etməmisiniz.</p>
            ) : (
              <div className="user-favorites-grid">
                {favoriteFlowers.map((flower) => (
                  <article
                    className="user-favorite-card"
                    key={flower.id}
                  >
                    <img src={flower.image} alt={flower.name} />

                    <div>
                      <h3>{flower.name}</h3>
                      <p>{flower.price} AZN</p>
                    </div>

                    <button
                      onClick={() => toggle(flower.id)}
                      aria-label="Sevimlilərdən sil"
                      title="Sevimlilərdən sil"
                    >
                      <Trash2 size={18} />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "profile" && (
          <section className="user-section">
            <User size={30} />
            <h2>Şəxsi məlumatlar</h2>

            {editingProfile ? (
              <div className="profile-edit-form">
                <label>
                  Ad, soyad
                  <input
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                  />
                </label>

                <label>
                  E-poçt
                  <input type="email" value={profileEmail} readOnly disabled />
                </label>

                <label>
                  Telefon
                  <input
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                  />
                </label>

                <label>
                  Çatdırılma ünvanı
                  <input
                    value={profileAddress}
                    onChange={(e) => setProfileAddress(e.target.value)}
                  />
                </label>

                <label>
                  Doğum tarixi
                  <input
                    type="date"
                    value={profileBirth}
                    onChange={(e) => setProfileBirth(e.target.value)}
                  />
                </label>

                {profileMsg && <p role="alert">{profileMsg}</p>}

                <button onClick={saveProfile} disabled={profileBusy}>
                  {profileBusy ? "Yadda saxlanılır..." : "Yadda saxla"}
                </button>
              </div>
            ) : (
              <>
                <p><strong>Ad, soyad:</strong> {profileName}</p>
                <p><strong>E-poçt:</strong> {profileEmail}</p>
                <p>
                  <strong>Telefon:</strong>{" "}
                  {profilePhone || "Qeyd edilməyib"}
                </p>
                <p>
                  <strong>Ünvan:</strong>{" "}
                  {profileAddress || "Qeyd edilməyib"}
                </p>
                <p>
                  <strong>Doğum tarixi:</strong>{" "}
                  {profileBirth || "Qeyd edilməyib"}
                </p>

                <button onClick={() => setEditingProfile(true)}>
                  Məlumatları redaktə et
                </button>
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
