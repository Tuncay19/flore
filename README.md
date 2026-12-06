# Florè — seçimini yarat

Florè Bakı üçün fərdi gül seçim və sifariş platformasıdır. Müştəri hazır buket seçmək əvəzinə kataloqdan gülləri və miqdarları özü müəyyən edir.

## Bu branch-də olanlar

- 15 gül çeşidi üçün ayrıca məhsul məlumatları və lokal fotolar
- Azərbaycan, rus və ingilis dili seçimi
- Açıq və tünd görünüş rejimi
- Axtarış, əhval filtrləri, sevimlilər və səbət
- Giriş və qeydiyyat interfeysi
- Xidmətlər, dekor, çatdırılma və özəl günlər bölmələri
- AI Buket Studiyası: strukturlaşdırılmış gül planı, stil/forma/qablaşdırma seçimləri, düzəlişlər və sifarişə əlavə etmə
- Server tərəfdə buket planı üçün yoxlama və generasiya sorğularına limit

> AI preview şəkli yalnız serverdə image-generation provider konfiqurasiya ediləndə yaradılır. Provider qoşulmayıbsa, strukturlaşdırılmış buket planı işləyir, amma real AI şəkli yaradılmır. Şəkildəki çiçək sayı real sifariş siyahısını əvəz etmir.

## Lokal işə salma

Tələblər: Node.js, npm və Python.

### Backend

PowerShell-də:

```powershell
cd BackEnd
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python -m uvicorn app.main:app --reload --port 8000
```

### Frontend

Yeni terminalda:

```powershell
cd frontend
npm ci
npm run dev
```

Vite adətən `http://localhost:5173` ünvanında açılır. Frontend `/api` sorğularını `http://127.0.0.1:8000` ünvanındakı backend-ə yönləndirir.

## Konfiqurasiya

- Google girişi üçün `frontend/.env.example` faylındakı `VITE_GOOGLE_CLIENT_ID` və `BackEnd/.env.example` faylındakı `GOOGLE_CLIENT_ID` eyni Google OAuth Web client ID olmalıdır.
- AI preview üçün `AI_IMAGE_PROVIDER_URL` və `AI_IMAGE_API_KEY` yalnız `BackEnd/.env` daxilində qurulmalıdır. Açarı frontend-ə yazmayın.
- Ödəniş inteqrasiyası konfiqurasiya edilməyib; sifariş axınını canlı ödəniş kimi təqdim etməyin.
- `.env` fayllarını və real açarları GitHub-a göndərməyin. `.env.example` faylları yalnız nümunə dəyərlər saxlayır.

## Yoxlama qeydi

Bu branch-də frontend üçün `npm run build` uğurla tamamlanıb. Backend testləri bu təhvil zamanı icra edilməyib.

Branch: `codex/flore-complete-update`.

GitHub `main` branch-ində bu branch-in başladığı commit-dən sonra əlavə yeniliklər var. Rebase zamanı 11 faylda konflikt yarandı; merge etməzdən əvvəl həmin fərqləri həll edib funksiyaları yenidən yoxlamaq lazımdır. Bu branch hələ `main`-ə birləşdirilməyib.
