
import { useState } from "react";
import { Building2, ArrowLeft, FileCheck, Upload } from "lucide-react";
import { api } from "../api";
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
  const [document, setDocument] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const { t } = useLang();

  const readAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("read"));
      reader.readAsDataURL(file);
    });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!document) {
      setMessage("Zəhmət olmasa şirkət sənədini seçin.");
      return;
    }

    if (!["application/pdf", "image/jpeg", "image/png"].includes(document.type)) {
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
          document_name: document.name,
          document_data: await readAsDataUrl(document),
        },
      });

      setSent(true);
      setMessage(res.message);
    } catch (err) {
      setMessage(errorMessage(err, t));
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

        <p className="admin-eyebrow">FLORÈ PARTNER</p>
        <h1>Şirkət qeydiyyatı</h1>

        <p>
          Florè ailəsinə qoşulun və məhsullarınızı
          müştərilərə təqdim edin.
        </p>

        <form onSubmit={handleSubmit}>
          <label>
            Şirkətin adı
            <input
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
              placeholder="company@example.com"
              required
            />
          </label>

          <label>
            Telefon
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+994..."
              required
            />
          </label>

          <label>
            Şirkətin ünvanı
            <input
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
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) =>
                  setDocument(e.target.files?.[0] || null)
                }
                required
              />
            </span>
          </label>

          {document && (
            <p className="company-document-selected">
              <FileCheck size={18} />
              Sənəd seçildi
            </p>
          )}

          <button
            type="submit"
            className="company-register-submit"
            disabled={busy || sent}
          >
            {busy ? "Göndərilir..." : sent ? "Göndərildi" : "Müraciət göndər"}
          </button>

          {message && (
            <p className="company-register-message">{message}</p>
          )}
        </form>

        <p className="company-register-note">
          Qeydiyyatdan sonra müraciətiniz admin tərəfindən yoxlanılacaq.
        </p>
      </div>
    </main>
  );
}
