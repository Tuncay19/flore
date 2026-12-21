import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../Auth";
import { errorMessage, useLang } from "../i18n";

const pageSize = 50;

export function usePanelOrders<T extends { id: number }>(
  path: "/admin/orders" | "/companies/me/orders",
  active: boolean,
) {
  const { token } = useAuth();
  const { t } = useLang();
  const [cursors, setCursors] = useState<number[]>([]);
  const [orders, setOrders] = useState<T[]>([]);
  const [older, setOlder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const before = cursors[cursors.length - 1];

  useEffect(() => {
    if (!active || !token) {
      setOrders([]);
      if (before) setCursors([]);
      setLoading(true);
      return;
    }
    let stopped = false;
    let pending = false;
    const fetchPage = async () => {
      if (pending) return;
      pending = true;
      try {
        const query = "?limit=" + (pageSize + 1) + (before ? "&before_id=" + before : "");
        const data = await api<T[]>(path + query, { token });
        if (stopped) return;
        setOrders(data.slice(0, pageSize));
        setOlder(data.length > pageSize);
        setError("");
      } catch (err) {
        if (!stopped) setError(errorMessage(err, t) || "Sifarişləri yükləmək mümkün olmadı.");
      } finally {
        pending = false;
        if (!stopped) setLoading(false);
      }
    };
    setError("");
    setLoading(true);
    setOrders([]);
    setOlder(false);
    fetchPage();
    const timer = window.setInterval(() => {
      if (!document.hidden) fetchPage();
    }, 20000);
    window.addEventListener("focus", fetchPage);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", fetchPage);
    };
  }, [active, path, token, t, cursors]);

  const controls = (
    <>
      <div className="panel-order-controls">
        <button type="button" disabled={loading} onClick={() => setCursors([])}>Yenilə</button>
        {before && <button type="button" disabled={loading} onClick={() => setCursors(cursors.slice(0, -1))}>Daha yeni sifarişlər</button>}
        {older && orders.length > 0 && <button type="button" disabled={loading} onClick={() => setCursors([...cursors, orders[orders.length - 1].id])}>Daha əvvəlki sifarişlər</button>}
      </div>
      {loading && <p role="status">Sifarişlər yüklənir…</p>}
      {error && <p role="alert">{error}</p>}
    </>
  );
  return { orders, setOrders, controls, empty: !error && !loading && !orders.length };
}
