
import { useRef, useState } from "react";
import { Building2, ArrowLeft, FileCheck, Upload } from "lucide-react";
import { api, ApiError } from "../api";
import { errorMessage, useLang } from "../i18n";

export default function CompanyRegister({
  onBack,
}: {
  onBack: () => void;
}) {
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [sector, setSector] = useState("");
  const [password, setPassword] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [document, setDocument] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const { t } = useLang();

  const readAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Sənədi oxumaq mümkün olmadı. Faylı yenidən seçin."));
      reader.readAsDataURL(file);
    });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (busy || sent) return;
    const fields = [
      [companyName, 2, "Şirkətin adını daxil edin."],
      [phone, 5, "Telefon nömrəsini daxil edin."],
      [address, 3, "Şirkətin ünvanını daxil edin."],
    ] as const;
    for (const [value, length, error] of fields) {
      if (value.trim().length < length) { setMessage(error); return; }
    }
    if (new TextEncoder().encode(password).length > 72) {
      setMessage("Şifrə 72 baytdan uzun ola bilməz. Daha qısa şifrə seçin.");
      return;
    }
    if (!document || !document.size) {
      fileInput.current?.focus();
      setMessage(document ? "Fayl boşdur və ya oxunmur. Başqa sənəd seçin." : "Zəhmət olmasa şirkət sənədini seçin.");
      return;
    }

    const extension = document.name.split(".").pop()?.toLowerCase() ?? "";
    const types: Record<string, string> = { pdf: "application/pdf", jpeg: "image/jpeg", jpg: "image/jpeg", png: "image/png" };
    const mime = document.type && document.type !== "application/octet-stream" ? document.type : types[extension];
    if (!Object.values(types).includes(mime)) {
      setMessage("Sənəd PDF, JPG və ya PNG formatında olmalıdır.");
      return;
    }

    if (document.size > 3 * 1024 * 1024) {
      setMessage("Sənədin ölçüsü 3 MB-dan çox olmamalıdır.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const res = await api<{ message: string }>("/companies/register", {
        method: "POST",
        body: {
          company_name: companyName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          sector,
          password,
          document_name: document.name.length <= 150 ? document.name : document.name.slice(-150),
          document_data: (await readAsDataUrl(document)).replace(/^data:[^;]*;/, `data:${mime};`),
        },
      });

      setPassword("");
      setSent(true);
      setMessage(res.message);
    } catch (err) {
      setMessage(err instanceof ApiError && err.status === 409
        ? "Bu e-poçtla artıq hesab var. Şirkət üçün başqa e-poçt seçin və ya mövcud hesaba daxil olun."
        : err instanceof ApiError && err.status === 413
          ? "Sənəd serverin icazə verdiyi ölçüdən böyükdür. Daha kiçik fayl seçin."
          : err instanceof Error && !(err instanceof ApiError) ? err.message : errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="company-register-page">
      <button className="company-back-button" onClick={onBack}>
        <ArrowLeft size={18} /> Geri
      </button>

      <div className="company-register-card">
        <Building2 size={35} />

        <p className="admin-eyebrow">FLORÈ TƏRƏFDAŞI</p>
        <h1>Şirkət qeydiyyatı</h1>

        <p>
          Florè ailəsinə qoşulun və məhsullarınızı
          müştərilərə təqdim edin.
        </p>

        {sent ? <div className="company-sent" role="status">
          <FileCheck size={28} />
          <p>{message}</p>
          <button type="button" className="company-register-submit" onClick={onBack}>Mağazaya qayıt</button>
        </div> : <form onSubmit={handleSubmit} onChange={() => setMessage("")}>
          <label>
            Şirkətin adı
            <input
              maxLength={100}
              autoComplete="organization"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Şirkətinizin adı"
              required
            />
          </label>

          <label>
            E-poçt
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sirket@numune.az"
              required
            />
          </label>

          <label>
            Telefon
            <input
              type="tel"
              maxLength={30}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+994..."
              required
            />
          </label>

          <label>
            Şirkətin ünvanı
            <input
              maxLength={255}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Şəhər, küçə və ünvan"
              required
            />
          </label>

          <label>
            Fəaliyyət sahəsi
            <select
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              required
            >
              <option value="">Fəaliyyət sahəsini seçin</option>
              <option value="flowers">Gül mağazası</option>
              <option value="gifts">Hədiyyə mağazası</option>
              <option value="decor">Dekorasiya</option>
              <option value="other">Digər</option>
            </select>
          </label>

          <label>
            Şifrə
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Ən azı 8 simvol"
              required
            />
          </label>

          <label className="company-document-label">
            Şirkət sənədi
            <span className="company-upload-area">
              <Upload size={23} />
              {document ? document.name : "Sənəd seçmək üçün klikləyin"}
              <small>PDF, JPG və ya PNG · ən çox 3 MB</small>
              <input
                ref={fileInput}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) =>
                  setDocument(e.target.files?.[0] || null)
                }
                aria-required="true"
              />
            </span>
          </label>

          {document && document.size > 0 && (
            <p className="company-document-selected">
              <FileCheck size={18} />
              Sənəd seçildi
            </p>
          )}

          <button
            type="submit"
            className="company-register-submit"
            disabled={busy}
          >
            {busy ? "Göndərilir..." : "Müraciət göndər"}
          </button>

          {message && (
            <p className="company-register-message" role="alert">{message}</p>
          )}
        </form>}

        <p className="company-register-note">
          Qeydiyyatdan sonra müraciətiniz admin tərəfindən yoxlanılacaq.
        </p>
      </div>
    </main>
  );
}
