import { createContext, FormEvent, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Check, X } from "lucide-react";
import { useToast } from "./toast";
import { api, ApiError, type TokenOut, type User } from "./api";
import GoogleButton, { googleLoginAvailable } from "./GoogleButton";

type AuthState = {
  user: User | null;
  token: string;
  authOpen: boolean;
  setSession: (session: TokenOut) => void;
  updateUser: (user: User) => void;
  logout: () => void;
  openAuth: (message?: string) => void;
  closeAuth: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

// Giriş vəziyyətini tətbiq boyu paylaşır; səhifə yenilənəndə tokenlə bərpa edir.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [authOpen, setAuthOpen] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!token || user) return;
    let cancelled = false;
    api<User>("/auth/me", { token })
      .then(profile => { if (!cancelled) setUser(profile); })
      .catch(error => {
        if (cancelled) return;
        if (error instanceof ApiError && [401, 403].includes(error.status)) {
          localStorage.removeItem("token");
          setToken("");
          toast("Sessiya bitib. Yenidən daxil olun.");
        } else {
          toast("Hesab yüklənmədi. Bağlantını yoxlayıb səhifəni yeniləyin.");
        }
      });
    return () => { cancelled = true; };
  }, [token, user, toast]);

  const setSession = useCallback((session: TokenOut) => {
    localStorage.setItem("token", session.access_token);
    setToken(session.access_token);
    setUser(session.user);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    setToken("");
    setUser(null);
  }, []);

  const updateUser = useCallback((nextUser: User) => setUser(nextUser), []);
  const openAuth = useCallback((_message?: string) => setAuthOpen(true), []);
  const closeAuth = useCallback(() => setAuthOpen(false), []);
  const value = useMemo(() => ({ user, token, authOpen, setSession, updateUser, logout, openAuth, closeAuth }), [user, token, authOpen, setSession, updateUser, logout, openAuth, closeAuth]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider tapılmadı (main.tsx-ə bax)");
  return context;
}

type Tab = "login" | "register";
type FieldName = "full_name" | "email" | "phone" | "password" | "password_confirm";
type FieldErrors = Partial<Record<FieldName, string>>;
type Message = { tone: "error" | "success"; text: string } | null;
type Props = { open: boolean; close: () => void; onSession: (session: TokenOut) => void; registerCompany?: () => void };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(tab: Tab, data: Record<string, string>): FieldErrors {
  const errors: FieldErrors = {};
  if (tab === "register" && data.full_name.trim().length < 2) errors.full_name = "Ad və soyad ən azı 2 simvol olmalıdır.";
  if (!emailPattern.test(data.email.trim())) errors.email = "Düzgün e-poçt ünvanı yazın.";
  if (data.password.length < 8) errors.password = "Parol ən azı 8 simvol olmalıdır.";
  if (new TextEncoder().encode(data.password).length > 72) errors.password = "Şifrə 72 baytdan uzun ola bilməz.";
  if (tab === "register" && data.password !== data.password_confirm) errors.password_confirm = "Parollar eyni olmalıdır.";
  if (data.phone && !/^[0-9\s()-]{7,18}$/.test(data.phone.trim())) errors.phone = "Telefon nömrəsini düzgün formatda yazın.";
  return errors;
}

export function AuthModal({ open, close, onSession, registerCompany }: Props) {
  const [recover, setRecover] = useState(false);
  const [tab, setTab] = useState<Tab>("login");
  const [message, setMessage] = useState<Message>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef(close);
  const completionTimerRef = useRef<number | null>(null);
  closeRef.current = close;

  const requestClose = useCallback(() => {
    if (completionTimerRef.current) window.clearTimeout(completionTimerRef.current);
    completionTimerRef.current = null;
    setBusy(false);
    setMessage(null);
    setErrors({});
    setRecover(false);
    closeRef.current();
  }, []);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.classList.add("auth-open");

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((element) => !element.hidden);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("auth-open");
      previousFocusRef.current?.focus();
    };
  }, [open, requestClose]);

  useEffect(() => {
    if (!open) return;
    const focusFrame = window.requestAnimationFrame(() => firstFieldRef.current?.focus());
    return () => window.cancelAnimationFrame(focusFrame);
  }, [open, tab]);

  useEffect(() => () => {
    if (completionTimerRef.current) window.clearTimeout(completionTimerRef.current);
  }, []);

  const clearFieldError = (field: FieldName) => {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    if (message?.tone === "error") setMessage(null);
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    data.email = data.email.trim();
    data.full_name = data.full_name?.trim() || "";
    data.phone = data.phone?.trim() || "";
    const nextErrors = validate(tab, data);
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setMessage({ tone: "error", text: "Zəhmət olmasa, qeyd olunan sahələri düzəldin." });
      const firstInvalid = Object.keys(nextErrors)[0];
      window.requestAnimationFrame(() => (form.elements.namedItem(firstInvalid) as HTMLElement | null)?.focus());
      return;
    }

    if (tab === "login") {
      delete data.full_name;
      delete data.phone;
      delete data.country_code;
      delete data.birth_date;
    }
    delete data.password_confirm;
    if (!data.phone) delete data.phone;
    if (!data.birth_date) delete data.birth_date;

    setBusy(true);
    setMessage(null);
    try {
      const session = await api<TokenOut>(tab === "login" ? "/auth/login" : "/auth/register", {
        method: "POST",
        body: data,
      });
      setMessage({ tone: "success", text: tab === "login" ? "Xoş gördük. Hesabınıza daxil oldunuz." : "Hesabınız uğurla yaradıldı." });
      completionTimerRef.current = window.setTimeout(() => {
        onSession(session);
        form.reset();
        requestClose();
      }, 650);
    } catch (error) {
      setMessage({ tone: "error", text: (error instanceof Error && error.message) || "Hazırda əməliyyatı tamamlamaq olmur." });
      setBusy(false);
    }
  }

  function switchTab(next: Tab) {
    setTab(next);
    setMessage(null);
    setErrors({});
  }

  if (!open) return null;

  const fieldState = (field: FieldName) => ({
    "aria-invalid": Boolean(errors[field]),
    "aria-describedby": errors[field] ? `${field}-error` : undefined,
    onChange: () => clearFieldError(field),
  });

  return (
    <div className="auth-layer">
      <button className="auth-backdrop" type="button" onClick={requestClose} aria-label="Giriş pəncərəsini bağla" />
      <section className="auth-modal" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <div className="auth-form-panel">
          <button className="auth-close" type="button" onClick={requestClose} aria-label="Bağla"><X size={19} /></button>
          <p className="auth-eyebrow">FLORÈ HESAB</p>
          {recover ? <PasswordRecovery back={() => { setRecover(false); switchTab("login"); }} /> : <>
          <h2 id="auth-title">{tab === "login" ? "Yenidən xoş gəldin." : "Hesabını yarat."}</h2>
          <p className="auth-intro">{tab === "login" ? "Sevimlilərinə, sifarişlərinə və xüsusi günlərinə qayıt." : "Seçimlərini və xüsusi günlərini bir yerdə saxla."}</p>

          <div className="auth-tabs" role="tablist" aria-label="Hesab əməliyyatları">
            <button id="login-tab" type="button" role="tab" aria-selected={tab === "login"} aria-controls="auth-form" className={tab === "login" ? "active" : ""} onClick={() => switchTab("login")}>Giriş</button>
            <button id="register-tab" type="button" role="tab" aria-selected={tab === "register"} aria-controls="auth-form" className={tab === "register" ? "active" : ""} onClick={() => switchTab("register")}>Qeydiyyat</button>
          </div>

          {registerCompany && <button className="company-register-link" type="button" disabled={busy}
            onClick={() => { requestClose(); registerCompany(); }}>
            Şirkət kimi qeydiyyat <ArrowUpRight size={16} />
          </button>}

          {googleLoginAvailable ? <><GoogleButton onSuccess={(session) => { onSession(session); requestClose(); }} onError={(text) => setMessage({ tone: "error", text })} /><div className="auth-or"><span>və ya</span></div></> : <p className="auth-google-note">Google ilə giriş hazırda əlçatan deyil.</p>}
          <form id="auth-form" key={tab} onSubmit={submit} noValidate aria-labelledby={tab === "login" ? "login-tab" : "register-tab"}>
            {tab === "register" && <label>Ad, soyad
              <input ref={firstFieldRef} name="full_name" autoComplete="name" {...fieldState("full_name")} />
              {errors.full_name && <span id="full_name-error" className="auth-field-error">{errors.full_name}</span>}
            </label>}
            <label>E-poçt
              <input ref={tab === "login" ? firstFieldRef : undefined} name="email" type="email" autoComplete="email" inputMode="email" {...fieldState("email")} />
              {errors.email && <span id="email-error" className="auth-field-error">{errors.email}</span>}
            </label>
            {tab === "register" && <>
              <div className="auth-two"><label>Doğum tarixi<input name="birth_date" type="date" autoComplete="bday" /><span className="auth-hint">İxtiyari</span></label><label>Ölkə kodu<select name="country_code" defaultValue="+994"><option value="+994">+994</option></select></label></div>
              <label>Telefon
                <input name="phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="50 000 00 00" {...fieldState("phone")} />
                {errors.phone ? <span id="phone-error" className="auth-field-error">{errors.phone}</span> : <span className="auth-hint">İxtiyari</span>}
              </label>
            </>}
            <label>Parol
              <input name="password" type="password" autoComplete={tab === "login" ? "current-password" : "new-password"} {...fieldState("password")} />
              {errors.password ? <span id="password-error" className="auth-field-error">{errors.password}</span> : <span className="auth-hint">Ən azı 8 simvol</span>}
            </label>
            {tab === "register" && <label>Parolu təsdiqlə
              <input name="password_confirm" type="password" autoComplete="new-password" {...fieldState("password_confirm")} />
              {errors.password_confirm && <span id="password_confirm-error" className="auth-field-error">{errors.password_confirm}</span>}
            </label>}
            {tab === "login" && <button type="button" className="forgot-link" disabled={busy}
              onClick={() => setRecover(true)}>Şifrəni unutdum</button>}
            <button className="primary auth-submit" disabled={busy}>{busy ? (tab === "login" ? "Daxil olunur…" : "Hesab yaradılır…") : <>{tab === "login" ? "Daxil ol" : "Qeydiyyatdan keç"}<ArrowUpRight size={17} /></>}</button>
          </form>

          {message && <p className={`auth-message ${message.tone}`} role={message.tone === "error" ? "alert" : "status"}>{message.tone === "success" && <Check size={16} />}{message.text}</p>}

          </>}
        </div>
        <aside className="auth-floral" aria-hidden="true">
          <img src="/images/flowers/pion.jpeg" alt="" />
          <div><span>Florè</span><b>Hər hədiyyənin<br />öz dili var.</b><em>BAKI · ÇİÇƏK ATELYESİ</em></div>
        </aside>
      </section>
    </div>
  );
}

function PasswordRecovery({ back }: { back: () => void }) {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"send" | "confirm" | "done">("send");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    setPending(true);
    setError("");
    try {
      const sending = step === "send";
      const result = await api<{ message: string }>(sending ? "/auth/forgot-password" : "/auth/reset-password", {
        method: "POST", body: sending ? { email } : { email, code: data.get("code"), password: data.get("password") },
      });
      setMessage(result.message);
      setStep(sending ? "confirm" : "done");
    } catch (err) {
      setError((err instanceof Error && err.message) || "Məlumatları və internet bağlantısını yoxlayın.");
    } finally { setPending(false); }
  }

  return <>
    <h2 id="auth-title">Şifrəni bərpa et</h2>
    <p className="auth-intro" role="status">{message || "Hesabınıza bağlı e-poçt ünvanını yazın."}</p>
    {step !== "done" && <form onSubmit={submit} key={step}>
      <label>E-poçt<input type="email" autoComplete="email" autoFocus={step === "send"} required
        value={email} readOnly={step === "confirm"} onChange={e => setEmail(e.target.value)}/></label>
      {step === "confirm" && <>
        <label>Bərpa kodu<input name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus
          required pattern="[0-9]{8}" maxLength={8} placeholder="8 rəqəm" /></label>
        <label>Yeni şifrə<input name="password" type="password" autoComplete="new-password" required
          minLength={8} maxLength={72} placeholder="Ən azı 8 simvol"/></label>
      </>}
      <button disabled={pending} className="primary auth-submit">{pending ? "Gözləyin…" : step === "send" ? "Kodu göndər" : "Şifrəni dəyiş"}</button>
      {step === "confirm" && <button type="button" disabled={pending} className="forgot-link"
        onClick={() => { setStep("send"); setMessage(""); setError(""); }}>Yeni kod istə</button>}
    </form>}
    {error && <p role="alert" className="auth-message error">{error}</p>}
    <button className="forgot-link" type="button" disabled={pending} onClick={back}>Girişə qayıt</button>
  </>;
}
