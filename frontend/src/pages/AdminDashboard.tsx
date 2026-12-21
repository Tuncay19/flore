import PreparationDetails, { type Preparation } from "./PreparationDetails";
import { usePanelTab } from "./usePanelTab";
import { Inbox } from "../Contact";
import { usePanelOrders } from "./usePanelOrders";
import { useCallback, useEffect, useState } from "react";
import {
  LayoutDashboard,
  Building2,
  Users,
  ShoppingBag,
  LogOut,
  Check,
  X,
  Clock,
  Search,
  Mail,
} from "lucide-react";
import { useAuth } from "../Auth";
import { API, api, type OrderOut } from "../api";
import { errorMessage, useLang } from "../i18n";

const panelTabs = ["overview", "companies", "users", "orders", "messages"] as const;
type Tab = typeof panelTabs[number];

type Company = {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  sector: string;
  document_name: string;
  status: "pending" | "approved" | "rejected";
};

type Stats = {
  companies_total: number;
  companies_pending: number;
  companies_approved: number;
  companies_rejected: number;
  users_total: number;
  orders_total: number;
  revenue_total: number;
};

type AdminUser = {
  id: number;
  full_name: string;
  email: string;
  role: string;
  loyalty_level: string;
  created_at: string;
};

type AdminOrder = Preparation & OrderOut & {
  customer_name: string;
  phone: string;
  user_id: number | null;
};

const orderStatuses = [
  { id: "new", label: "Qəbul edildi" },
  { id: "confirmed", label: "Təsdiqlənib" },
  { id: "preparing", label: "Hazırlanır" },
  { id: "delivering", label: "Yoldadır" },
  { id: "delivered", label: "Çatdırılıb" },
  { id: "completed", label: "Tamamlanıb" },
  { id: "refunded", label: "Məbləğ qaytarılıb" },
  { id: "cancelled", label: "Ləğv edilib" },
];

const sectorNames: Record<string, string> = {
  flowers: "Gül mağazası",
  gifts: "Hədiyyə mağazası",
  other: "Digər",
};

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = usePanelTab<Tab>(panelTabs, "overview");
  const { logout, user } = useAuth();
  const [search, setSearch] = useState("");

  const { t } = useLang();
  const { token } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const { orders, setOrders, controls, empty } = usePanelOrders<AdminOrder>("/admin/orders", activeTab === "orders");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;

    // Hər sorğu ayrıca yüklənir: biri xəta versə, qalanları yenə də göstərilir
    const results = await Promise.allSettled([
      api<Company[]>("/admin/companies", { token }),
      api<Stats>("/admin/stats", { token }),
      api<AdminUser[]>("/admin/users", { token }),
    ]);
    const [c, st, u] = results;

    if (c.status === "fulfilled") setCompanies(c.value);
    if (st.status === "fulfilled") setStats(st.value);
    if (u.status === "fulfilled") setUsers(u.value);

    const failed = results.find((r) => r.status === "rejected");
    setError(failed && failed.status === "rejected" ? errorMessage(failed.reason, t) : "");
  }, [token, t]);

  useEffect(() => {
    if (activeTab === "orders" || activeTab === "messages") return;
    load();
    window.addEventListener("focus", load);
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, 20000);
    return () => {
      window.removeEventListener("focus", load);
      window.clearInterval(timer);
    };
  }, [load, activeTab]);

  const updateStatus = async (
    id: number,
    status: "approved" | "rejected"
  ) => {
    if (!token) return;

    try {
      const updated = await api<Company>(`/admin/companies/${id}`, {
        method: "PATCH",
        token,
        body: { status },
      });

      // Rədd edilən müraciət bazadan silinir, ona görə siyahıdan çıxarılır
      setCompanies((previous) =>
        status === "rejected"
          ? previous.filter((company) => company.id !== id)
          : previous.map((company) => (company.id === id ? updated : company))
      );
      load(); // statistika yenilənsin
    } catch (err) {
      setError(errorMessage(err, t));
    }
  };

  const changeOrderStatus = async (id: number, status: string) => {
    if (!token) return;
    try {
      const updated = await api<AdminOrder>(`/admin/orders/${id}`, {
        method: "PATCH",
        token,
        body: { status },
      });
      setOrders((previous) => previous.map((order) => order.id === id ? { ...order, ...updated } : order));
      load();
    } catch (err) {
      setError(errorMessage(err, t));
    }
  };

  // Sənəd yalnız admin tokeni ilə açılır, ona görə fayl yüklənib yeni pəncərədə göstərilir
  const openDocument = async (id: number) => {
    try {
      const res = await fetch(`${API}/admin/companies/${id}/document`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error("document");

      const url = URL.createObjectURL(await res.blob());
      window.open(url, "_blank");
    } catch {
      setError("Sənədi açmaq mümkün olmadı.");
    }
  };

  const tabs = [
    { id: "overview" as Tab, label: "Ümumi baxış", icon: LayoutDashboard },
    { id: "companies" as Tab, label: "Şirkətlər", icon: Building2 },
    { id: "users" as Tab, label: "İstifadəçilər", icon: Users },
    { id: "orders" as Tab, label: "Sifarişlər", icon: ShoppingBag },
    { id: "messages" as Tab, label: "Mesajlar", icon: Mail },
  ];

  const pendingCount = companies.filter(
    (company) => company.status === "pending"
  ).length;

  const approvedCount = companies.filter(
    (company) => company.status === "approved"
  ).length;

  const matchesSearch = (company: Company) =>
    `${company.name} ${company.email}`
      .toLowerCase()
      .includes(search.toLowerCase());

  // Müraciətlər (gözləyənlər) və şirkətlər (yalnız təsdiqlənmişlər) ayrıdır
  const pendingList = companies.filter(
    (company) => company.status === "pending" && matchesSearch(company)
  );
  const approvedList = companies.filter(
    (company) => company.status === "approved" && matchesSearch(company)
  );

  const confirmAndUpdate = (company: Company, status: "approved" | "rejected") => {
    if (status === "rejected") {
      const message =
        company.status === "approved"
          ? "Şirkət, hesabı və məhsulları həmişəlik silinəcək. Davam edək?"
          : "Müraciət rədd ediləcək və bütün məlumatı silinəcək. Davam edək?";
      if (!window.confirm(message)) return;
    }
    updateStatus(company.id, status);
  };

  const companyCard = (company: Company) => (
    <div className="company-application" key={company.id}>
      <div>
        <h3>{company.name}</h3>
        <p>{company.email}</p>
        <p>
          {company.phone} · {company.address} ·{" "}
          {sectorNames[company.sector] ?? sectorNames.other}
        </p>
        <p>
          <button onClick={() => openDocument(company.id)}>
            Sənədə bax: {company.document_name}
          </button>
        </p>

        <span className={`status ${company.status}`}>
          {company.status === "pending" ? "Gözləyir" : "Təsdiqlənib"}
        </span>
      </div>

      <div className="company-actions">
        {company.status === "pending" && (
          <button onClick={() => confirmAndUpdate(company, "approved")}>
            <Check size={16} />
            Təsdiqlə
          </button>
        )}

        <button onClick={() => confirmAndUpdate(company, "rejected")}>
          <X size={16} />
          {company.status === "pending" ? "Rədd et" : "Sil"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="admin-dashboard">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <h2>Florè</h2>
          <span>ADMİN PANELİ</span>
        </div>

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

        <button className="admin-logout" onClick={logout}>
          <LogOut size={19} />
          Çıxış
        </button>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <span>Florè · İdarəetmə</span>
          <span>{user?.full_name || "Admin"}</span>
        </header>

        <section className="admin-page-content">
          <p className="admin-eyebrow">İDARƏETMƏ PANELİ</p>

          <h1>{tabs.find((tab) => tab.id === activeTab)?.label}</h1>

          {error && <p role="alert">{error}</p>}

          {activeTab === "overview" && (
            <>
              <div className="admin-stats">
                <div className="admin-stat-card">
                  <Building2 />
                  <span>Bütün şirkətlər</span>
                  <strong>{approvedCount}</strong>
                </div>

                <div className="admin-stat-card">
                  <Clock />
                  <span>Gözləyən müraciətlər</span>
                  <strong>{pendingCount}</strong>
                </div>

                <div className="admin-stat-card">
                  <Users />
                  <span>İstifadəçilər</span>
                  <strong>{stats?.users_total ?? users.length}</strong>
                </div>

                <div className="admin-stat-card">
                  <ShoppingBag />
                  <span>Sifarişlər</span>
                  <strong>{stats?.orders_total ?? orders.length}</strong>
                </div>

                <div className="admin-stat-card">
                  <span>Ümumi satış</span>
                  <strong>{(stats?.revenue_total ?? 0).toFixed(2)} AZN</strong>
                </div>
              </div>

              <div className="company-applications">
                <h2>Gözləyən şirkət müraciətləri</h2>

                {companies.filter((company) => company.status === "pending").length === 0 && (
                  <p>Gözləyən müraciət yoxdur.</p>
                )}

                {companies
                  .filter((company) => company.status === "pending")
                  .slice(0, 3)
                  .map((company) => (
                    <div className="company-application" key={company.id}>
                      <div>
                        <h3>{company.name}</h3>
                        <p>{company.email}</p>
                      </div>

                      <span className="status pending">Gözləyir</span>
                    </div>
                  ))}

                <button onClick={() => setActiveTab("companies")}>
                  Müraciətlərə və şirkətlərə bax
                </button>
              </div>
            </>
          )}

          {activeTab === "companies" && (
            <div className="company-applications">
              <div className="admin-search">
                <Search size={18} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Şirkət və ya e-poçt axtar..."
                />
              </div>

              <h2>Gözləyən müraciətlər ({pendingList.length})</h2>

              {pendingList.length === 0 ? (
                <p>Gözləyən müraciət yoxdur.</p>
              ) : (
                pendingList.map(companyCard)
              )}

              <h2>Şirkətlər ({approvedList.length})</h2>

              {approvedList.length === 0 ? (
                <p>Hələ təsdiqlənmiş şirkət yoxdur.</p>
              ) : (
                approvedList.map(companyCard)
              )}
            </div>
          )}

          {activeTab === "users" && (
            <div className="company-applications">
              <h2>İstifadəçilər ({users.length})</h2>

              {users.length === 0 ? (
                <p>İstifadəçi tapılmadı.</p>
              ) : (
                users.map((u) => (
                  <div className="company-application" key={u.id}>
                    <div>
                      <h3>{u.full_name}</h3>
                      <p>{u.email}</p>
                    </div>

                    <span className="status approved">
                      {u.role === "user"
                        ? u.loyalty_level.toUpperCase()
                        : u.role.toUpperCase()}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "messages" && <Inbox />}
          {activeTab === "orders" && (
            <div className="company-applications">
              <h2>Bütün sifarişlər</h2>
              {controls}
              {empty ? (
                <p>Hələ sifariş yoxdur.</p>
              ) : (
                orders.map((o) => (
                  <article className="company-application admin-order-card" key={o.id}>
                    <div>
                      <h3>
                        №{o.id} · {o.customer_name}
                      </h3>
                      <p>
                        {(o.items ?? [])
                          .map((i) => `${i.quantity}× ${i.name}`)
                          .join(", ")}
                      </p>
                      <p>
                        {new Date(o.created_at).toLocaleString("az-AZ", { dateStyle: "short", timeStyle: "short" })} ·{" "}
                        {o.user_id ? "Qeydiyyatlı" : "Qonaq"}
                      </p>
                      <p>{[o.phone, o.address].filter(Boolean).join(" · ")}</p>
                      <p>Alıcı · {o.receiver_name}</p>
                      <PreparationDetails order={o}/>
                      <label className="dashboard-order-control">Sifarişin vəziyyəti
                        <select value={o.status} onChange={(event) => changeOrderStatus(o.id, event.target.value)}>
                          {orderStatuses.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                          {!orderStatuses.some((item) => item.id === o.status) && <option value={o.status} disabled>{o.status === "request" ? "Sorğu qəbul edildi" : o.status}</option>}
                        </select>
                      </label>
                    </div>

                    <span className="status approved">{o.total} AZN</span>
                  </article>
                ))
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
