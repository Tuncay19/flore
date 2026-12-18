
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  LogOut,
  Plus,
  Trash2,
  Pencil,
  X,
  Banknote,
  Trophy,
} from "lucide-react";
import { useAuth } from "../Auth";
import { api, ApiError } from "../api";
import { errorMessage, useLang } from "../i18n";
import { refreshCatalog, imageUrl } from "../catalog";

type Product = {
  id: number;
  name: string;
  price: number;
  description: string;
  image: string;
};

type Tab = "overview" | "products" | "orders";

type CompanyOrder = {
  id: number;
  created_at: string;
  status: string;
  customer_name: string;
  phone: string;
  address: string;
  receiver_name: string;
  receiver_phone: string;
  payment_method: string;
  items: { name: string; quantity: number; unit_price: number }[];
  my_total: number;
  can_update_status: boolean;
};

type Stats = {
  revenue_total: number;
  sold_quantity: number;
  orders_total: number;
  top_product: { name: string; quantity: number; revenue: number } | null;
  sales: {
    order_id: number;
    created_at: string;
    status: string;
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }[];
};

const statusLabels: Record<string, string> = {
  request: "Sorğu qəbul edildi",
  new: "Qəbul edildi",
  confirmed: "Təsdiqlənib",
  preparing: "Hazırlanır",
  delivering: "Yoldadır",
  delivered: "Çatdırılıb",
  completed: "Tamamlanıb",
};

const companyStatuses = [
  { id: "preparing", label: "Hazırlanır" },
  { id: "delivering", label: "Yoldadır" },
  { id: "delivered", label: "Çatdırılıb" },
];

type ServerProduct = {
  id: number;
  name: string;
  price: number;
  description: string;
  image: string | null;
};

// Serverdəki şəkil yolunu brauzerdə açılan tam ünvana çevirir
const fromServer = (p: ServerProduct): Product => ({
  ...p,
  image: p.image ? imageUrl(p.image) : "",
});

export default function CompanyDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const { user, token, logout } = useAuth();
  const { t } = useLang();

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<CompanyOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");

  const fail = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) logout();
    alert(errorMessage(err, t));
  };

  // Şirkətin məhsulları bazadan yüklənir
  useEffect(() => {
    if (!token) return;

    api<ServerProduct[]>("/companies/me/products", { token })
      .then((list) => setProducts(list.map(fromServer)))
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const loadOrders = () => api<CompanyOrder[]>("/companies/me/orders", { token })
      .then((list) => { if (active) setOrders(list); })
      .catch(() => undefined);
    if (activeTab === "orders") setOrdersLoading(true);
    loadOrders().finally(() => { if (active) setOrdersLoading(false); });
    const timer = activeTab === "orders" ? window.setInterval(loadOrders, 20000) : undefined;
    return () => { active = false; if (timer) window.clearInterval(timer); };
  }, [activeTab, token]);

  // Satış statistikası "Ümumi baxış" açılanda yüklənir və 20 saniyədən bir yenilənir
  useEffect(() => {
    if (!token || activeTab !== "overview") return;
    let active = true;
    const loadStats = () => api<Stats>("/companies/me/stats", { token })
      .then((data) => { if (active) { setStats(data); setStatsError(false); } })
      .catch(() => { if (active) setStatsError(true); });
    loadStats();
    const timer = window.setInterval(loadStats, 20000);
    return () => { active = false; window.clearInterval(timer); };
  }, [activeTab, token]);

  const changeOrderStatus = async (id: number, status: string) => {
    try {
      const updated = await api<CompanyOrder>(`/companies/me/orders/${id}`, {
        method: "PATCH", token, body: { status },
      });
      setOrders((previous) => previous.map((order) => order.id === id ? updated : order));
    } catch (err) {
      fail(err);
    }
  };

  const resetForm = () => {
    setName("");
    setPrice("");
    setDescription("");
    setImage("");
    setEditingId(null);
    setShowForm(false);
  };

  const saveProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!name.trim() || !price || Number(price) <= 0) {
      alert("Məhsulun adını və düzgün qiymətini daxil edin.");
      return;
    }

    const body = {
      name: name.trim(),
      price: Number(price),
      description: description.trim(),
      // Yalnız yeni seçilmiş şəkil göndərilir; göndərilməsə köhnə şəkil qalır
      image: image.startsWith("data:") ? image : null,
    };

    try {
      if (editingId !== null) {
        const saved = await api<ServerProduct>(`/companies/me/products/${editingId}`, {
          method: "PUT",
          token: token ?? undefined,
          body,
        });

        setProducts((previous) =>
          previous.map((product) =>
            product.id === editingId ? fromServer(saved) : product
          )
        );
      } else {
        const saved = await api<ServerProduct>("/companies/me/products", {
          method: "POST",
          token: token ?? undefined,
          body,
        });

        setProducts((previous) => [...previous, fromServer(saved)]);
      }

      resetForm();
      refreshCatalog(true); // mağaza səhifəsində dərhal görünsün
    } catch (err) {
      fail(err);
    }
  };

  const editProduct = (product: Product) => {
    setEditingId(product.id);
    setName(product.name);
    setPrice(String(product.price));
    setDescription(product.description);
    setImage(product.image);
    setShowForm(true);
  };

  const deleteProduct = async (id: number) => {
    if (!window.confirm("Bu məhsulu silmək istəyirsiniz?")) return;

    try {
      await api(`/companies/me/products/${id}`, {
        method: "DELETE",
        token: token ?? undefined,
      });

      setProducts((previous) =>
        previous.filter((product) => product.id !== id)
      );
      refreshCatalog(true); // mağazadan da çıxsın
    } catch (err) {
      fail(err);
    }
  };

  const handleImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      alert("Şəkil JPG, PNG və ya WEBP formatında olmalıdır.");
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      alert("Şəklin ölçüsü 4 MB-dan çox olmamalıdır.");
      return;
    }

    const reader = new FileReader();

    reader.onloadend = () => {
      setImage(String(reader.result));
    };

    reader.readAsDataURL(file);
  };

  const totalValue = products.reduce(
    (sum, product) => sum + product.price,
    0
  );

  return (
    <div className="company-dashboard">
      <aside className="company-sidebar">
        <h2>Florè</h2>
        <p>ŞİRKƏT PANELİ</p>

        <button
          className={activeTab === "overview" ? "active" : ""}
          onClick={() => setActiveTab("overview")}
        >
          <LayoutDashboard size={19} /> Ümumi baxış
        </button>

        <button
          className={activeTab === "products" ? "active" : ""}
          onClick={() => setActiveTab("products")}
        >
          <Package size={19} /> Məhsullarım
        </button>

        <button
          className={activeTab === "orders" ? "active" : ""}
          onClick={() => setActiveTab("orders")}
        >
          <ShoppingBag size={19} /> Sifarişlərim
        </button>

        <button onClick={logout}>
          <LogOut size={19} /> Çıxış
        </button>
      </aside>

      <main className="company-content">
        <header>
          Xoş gəlmisiniz, {user?.full_name || "Şirkət"}!
        </header>

        {activeTab === "overview" && (
          <>
            <p className="admin-eyebrow">ŞİRKƏT PANELİ</p>
            <h1>Ümumi baxış</h1>

            <div className="admin-stats">
              <div className="admin-stat-card">
                <Package />
                <span>Məhsullarım</span>
                <strong>{products.length}</strong>
              </div>

              <div className="admin-stat-card">
                <ShoppingBag />
                <span>Sifarişlərim</span>
                <strong>{orders.length}</strong>
              </div>

              <div className="admin-stat-card">
                <span>Məhsulların ümumi dəyəri</span>
                <strong>{totalValue.toFixed(2)} AZN</strong>
              </div>

              <div className="admin-stat-card">
                <Banknote />
                <span>Satışdan ümumi gəlir</span>
                <strong>{stats ? `${stats.revenue_total.toFixed(2)} AZN` : "…"}</strong>
              </div>

              <div className="admin-stat-card">
                <Package />
                <span>Satılan məhsul sayı</span>
                <strong>{stats ? stats.sold_quantity : "…"}</strong>
              </div>

              <div className="admin-stat-card">
                <Trophy />
                <span>Ən çox satılan məhsul</span>
                <strong>{stats ? stats.top_product?.name ?? "Hələ yoxdur" : "…"}</strong>
                {stats?.top_product && (
                  <span>{stats.top_product.quantity} ədəd, {stats.top_product.revenue.toFixed(2)} AZN</span>
                )}
              </div>
            </div>

            <h2 className="sales-title">Satış tarixçəsi</h2>
            {statsError && <p role="alert">Satış məlumatı yüklənmədi. Serverin işlədiyini yoxlayın.</p>}
            {stats && stats.sales.length === 0 && <p>Hələ satış yoxdur.</p>}
            {stats && stats.sales.length > 0 && (
              <div className="sales-scroll">
                <table className="sales-table">
                  <thead>
                    <tr><th>Tarix</th><th>Sifariş</th><th>Məhsul</th><th>Say</th><th>Qiymət</th><th>Məbləğ</th><th>Vəziyyət</th></tr>
                  </thead>
                  <tbody>
                    {stats.sales.map((sale, index) => (
                      <tr key={`${sale.order_id}-${index}`}>
                        <td>{new Date(sale.created_at).toLocaleString("az-AZ", { dateStyle: "medium", timeStyle: "short" })}</td>
                        <td>№{sale.order_id}</td>
                        <td>{sale.name}</td>
                        <td>{sale.quantity}</td>
                        <td>{sale.unit_price.toFixed(2)} AZN</td>
                        <td>{sale.line_total.toFixed(2)} AZN</td>
                        <td>{statusLabels[sale.status] ?? sale.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {activeTab === "products" && (
          <>
            <h1>Məhsullarım</h1>

            <button
              className="company-add-button"
              onClick={() => {
                if (showForm) {
                  resetForm();
                } else {
                  setShowForm(true);
                }
              }}
            >
              {showForm ? <X size={18} /> : <Plus size={18} />}
              {showForm ? "Bağla" : "Yeni məhsul əlavə et"}
            </button>

            {showForm && (
              <form className="company-product-form" onSubmit={saveProduct}>
                <h2>
                  {editingId !== null
                    ? "Məhsulu redaktə et"
                    : "Yeni məhsul"}
                </h2>

                <label>
                  Məhsulun adı
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Məsələn: Qırmızı gül buketi"
                    required
                  />
                </label>

                <label>
                  Qiymət (AZN)
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="25"
                    required
                  />
                </label>

                <label>
                  Təsvir
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Məhsul haqqında məlumat..."
                  />
                </label>

                <label>
                  Məhsulun şəkli
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImage}
                  />
                </label>

                {image && (
                  <div className="company-image-preview">
                    <img src={image} alt="Məhsulun önizləməsi" />
                  </div>
                )}

                <button type="submit">
                  {editingId !== null
                    ? "Dəyişiklikləri yadda saxla"
                    : "Məhsulu yadda saxla"}
                </button>
              </form>
            )}

            <div className="company-product-list">
              {products.length === 0 ? (
                <p>Hələ məhsul əlavə edilməyib.</p>
              ) : (
                products.map((product) => (
                  <div className="company-product-card" key={product.id}>
                    {product.image && (
                      <img src={product.image} alt={product.name} />
                    )}

                    <div>
                      <h3>{product.name}</h3>
                      <p>{product.description}</p>
                      <strong>{product.price.toFixed(2)} AZN</strong>
                    </div>

                    <div className="company-product-actions">
                      <button
                        onClick={() => editProduct(product)}
                        title="Redaktə et"
                      >
                        <Pencil size={18} />
                      </button>

                      <button
                        onClick={() => deleteProduct(product.id)}
                        title="Sil"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {activeTab === "orders" && (
          <>
            <h1>Sifarişlərim</h1>
            {ordersLoading ? <p className="dashboard-empty">Sifarişlər yüklənir…</p> : orders.length === 0 ? (
              <section className="user-section"><ShoppingBag size={30} /><p>Məhsullarınıza aid sifariş hələ yoxdur.</p></section>
            ) : orders.map((order) => (
              <article className="dashboard-order" key={order.id}>
                <div className="dashboard-order-heading"><h2>Sifariş №{order.id}</h2><span className={`dashboard-status ${order.status}`}>{companyStatuses.find((item) => item.id === order.status)?.label ?? order.status}</span></div>
                <ul>{order.items.map((item, index) => <li key={`${item.name}-${index}`}><span>{item.quantity}× {item.name}</span><b>{(item.unit_price * item.quantity).toFixed(2)} AZN</b></li>)}</ul>
                <p className="dashboard-order-meta">{new Date(order.created_at).toLocaleString("az-AZ", { dateStyle: "medium", timeStyle: "short" })} · {order.customer_name} · {order.address}</p>
                <p className="dashboard-order-meta">Alıcı: {order.receiver_name} · {order.payment_method === "card" ? "Kartla ödəniş" : "Nağd ödəniş"}</p>
                <div className="dashboard-order-footer"><strong>Məhsullarınızın məbləği: {order.my_total.toFixed(2)} AZN</strong>
                  {order.can_update_status ? <label>Sifarişin vəziyyəti<select value={order.status} onChange={(event) => changeOrderStatus(order.id, event.target.value)}>{!companyStatuses.some((item) => item.id === order.status) && <option value={order.status} disabled>{order.status === "request" ? "Sorğu qəbul edildi" : order.status === "new" ? "Qəbul edildi" : order.status}</option>}{companyStatuses.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label> : <small>Bu sifarişdə başqa şirkətlərin məhsulları da var; vəziyyəti admin yeniləyir.</small>}
                </div>
              </article>
            ))}
          </>
        )}
      </main>
    </div>
  );
}
