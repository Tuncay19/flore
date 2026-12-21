import { useEffect, useState, type FormEvent } from "react";
import { Mail, Phone, Send } from "lucide-react";
import { api } from "./api";
import { useAuth } from "./Auth";

const env = import.meta.env;
const phone = env.VITE_CONTACT_PHONE?.trim();
const email = env.VITE_CONTACT_EMAIL?.trim();
const social = [
  ["Instagram", env.VITE_INSTAGRAM_URL],
  ["Facebook", env.VITE_FACEBOOK_URL],
  ["TikTok", env.VITE_TIKTOK_URL],
  ["WhatsApp", env.VITE_WHATSAPP_URL],
].filter(([, url]) => url && /^https:\/\/[^\s]+$/i.test(url));

export function ContactLinks() {
  return <div className="contact-links">
    {phone && <a href={"tel:" + phone.replace(/[^\d+]/g, "")}><Phone size={15}/>{phone}</a>}
    {email && <a href={"mailto:" + email}><Mail size={15}/>{email}</a>}
    {social.map(([label, url]) => <a key={label} href={url} target="_blank" rel="noopener noreferrer">{label}</a>)}
  </div>;
}

export function ContactPage() {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const form = e.currentTarget;
    setPending(true);
    setResult("");
    try {
      const data = await api<{message: string}>("/contact", {
        method: "POST", body: Object.fromEntries(new FormData(form)),
      });
      form.reset();
      setResult(data.message);
    } catch (err) {
      setResult((err instanceof Error && err.message) || "Mesajı göndərmək mümkün olmadı. Sahələri və bağlantını yoxlayın.");
    } finally { setPending(false); }
  }
  return <section className="contact-page">
    <div><p className="eyebrow">FLORÈ · BAKI</p><h1>Bizimlə əlaqə</h1>
      <p>Sualınızı yazın. Florè komandası qeyd etdiyiniz nömrə ilə sizinlə əlaqə saxlayacaq.</p>
      <ContactLinks />
    </div>
    <form onSubmit={submit}>
      <label>Ad, soyad<input name="name" required minLength={2} maxLength={100} autoComplete="name" /></label>
      <label>Telefon<input name="phone" type="tel" autoComplete="tel" required minLength={5} maxLength={30}/></label>
      <label>Mesajınız<textarea name="message" required minLength={3} maxLength={800} rows={5}/></label>
      <button disabled={pending} className="primary">{pending ? "Göndərilir…" : "Mesajı göndər"} <Send size={16}/></button>
      {result && <p role="status">{result}</p>}
    </form>
  </section>;
}

type Message = {id: number; name: string; phone: string; message: string; created_at: string};

export function Inbox() {
  const { token } = useAuth();
  const [items, setItems] = useState<Message[]>();
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    api<Message[]>("/admin/messages", {token})
      .then(data => { if (active) setItems(data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [token, reload]);
  return <div className="company-applications">
    <div className="panel-order-controls"><button onClick={() => setReload(n => n + 1)}>Yenilə</button></div>
    {error ? <p role="alert">Mesajları yükləmək mümkün olmadı.</p>
      : !items ? <p>Yüklənir…</p> : !items.length && <p>Hələ mesaj yoxdur.</p>}
    {items?.map(item => <article key={item.id} className="dashboard-order">
      <h3>{item.name}</h3>
      <p>{item.phone} · {new Date(item.created_at).toLocaleString("az-AZ")}</p>
      <p>{item.message}</p>
    </article>)}
  </div>;
}
