# Florè — seçimini yarat

Florè Bakı üçün fərdi gül seçim və sifariş platformasıdır. Müştəri hazır buket seçmək əvəzinə kataloqdan gülləri və miqdarları özü müəyyən edir.

## Bu branch-də olanlar

- 15 gül çeşidi üçün ayrıca məhsul məlumatları və lokal fotolar
- Azərbaycan, rus və ingilis dili seçimi
- Açıq və tünd görünüş rejimi
- Axtarış, əhval filtrləri, sevimlilər və səbət
- Giriş və qeydiyyat interfeysi
- Xidmətlər, çatdırılma və özəl günlər bölmələri
- Buket studiyası: strukturlaşdırılmış gül planı, stil/forma/qablaşdırma seçimləri, düzəlişlər və sifarişə əlavə etmə
- Serverdə buket planının yoxlanması və sifarişdə gül növləri ilə miqdarların tutuşdurulması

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

Mövcud bazada server ilk açılışda `bouquet_plans` cədvəlindən köhnə şəkil ünvanı və xidmət statusu sütunlarını silir. Planlar, gül siyahıları və sifariş əlaqələri qalır. Bu keçid üçün SQLite 3.35 və ya daha yeni versiyadan, yaxud PostgreSQL-dən istifadə edin.

- Serverin istehsal mühitində `APP_ENV=production` və ən azı 32 simvolluq, təsadüfi `SECRET_KEY` təyin edin. Lokal rejimdə açar boş olduqda server hər açılışda yeni açar yaradır, əvvəlki giriş sessiyaları bitir.
- Google girişi üçün `frontend/.env.example` faylındakı `VITE_GOOGLE_CLIENT_ID` və `BackEnd/.env.example` faylındakı `GOOGLE_CLIENT_ID` eyni Google OAuth Web client ID olmalıdır.
- Ödəniş inteqrasiyası konfiqurasiya edilməyib; sifariş axınını canlı ödəniş kimi təqdim etməyin.
- `.env` fayllarını və real açarları GitHub-a göndərməyin. `.env.example` faylları yalnız nümunə dəyərlər saxlayır.

## Mağaza və hesab bərpası

- Səhifə ünvanları `?view=catalog`, `?view=services`, `?view=contact` və `?view=dashboard&tab=orders` formasındadır. Panelə giriş hesabın roluna görə yoxlanılır.
- Səbətdəki məhsul kodları və sayları eyni brauzerdə saxlanır. Sifariş təsdiqlənəndə seçim təmizlənir. Məbləği server hesablayır.
- Server yenidən başlayanda `is_listed` sütunu əlavə olunur və məlum sınaq məhsulu ictimai satışdan çıxarılır. Köhnə sifarişlər və məhsulun idarəetmə qeydi qalır. Digər kompüterdə açılan tunel üçün həmin kompüterdə də kodu yeniləyin, serveri yenidən başladın və ön tərəfin yeni versiyasını işə salın.
- Şifrə bərpası üçün yalnız `BackEnd/.env` daxilində `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` və `SMTP_SECURITY` təyin edilir. 465 portu üçün `ssl`, 587 üçün `starttls` seçin. Kod 10 dəqiqə və ən çox 5 cəhd üçün keçərlidir. Sorğu tezliyi bir server prosesi daxilində məhdudlaşdırılır. Bərpa tamamlananda köhnə giriş sessiyaları bağlanır.
- Əlaqə forması mesajları admin panelinin **Mesajlar** bölməsinə yazır. Telefon, e-poçt və sosial keçidlər üçün `frontend/.env.example` faylındakı ictimai əlaqə sahələrini `frontend/.env` daxilində doldurub saytı yenidən yığın. Sosial keçidlər `https://` ilə başlamalıdır.

## Yoxlamalar

Layihənin kök qovluğunda `npm run typecheck --prefix frontend`, `npm run lint --prefix frontend` və `npm run build --prefix frontend` əmrlərini işlədin.

Backend mühitində `BackEnd` qovluğuna keçin. `python -m pip install pytest httpx pyflakes ruff` ilə yoxlama alətlərini quraşdırın. `python -m pytest -q tests` testləri işə salır, `python -m pyflakes app tests` və `ruff check app tests` isə kodu yoxlayır.
