# Florè — fərdi buket sifarişi

Florè Bakıda və ətraf ərazilərdə gül seçmək, buketin necə hazırlanacağını floristə bildirmək və çatdırılma üçün sifariş vermək imkanı yaradır. Alıcı gül növlərini və sayını özü seçir. Florist sifarişdəki siyahıya, qablaşdırma seçiminə və qeydlərə əsaslanır.

[Müdafiə ssenarisi və nümunə hesablamalar](MUDAFIE.md)

## Lokal işə salma

Sınaqdan keçirilən mühit Windows, Node.js 24, npm və Python 3.13-dür. Aşağıdakı əmrləri layihənin kök qovluğundan iki ayrı PowerShell pəncərəsində başladın.

### 1. Server

```powershell
Set-Location BackEnd
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

[Serverin vəziyyəti](http://127.0.0.1:8000/health) və [API sənədləri](http://127.0.0.1:8000/docs) server işə düşəndən sonra açılır. İlk açılışda cədvəllər yaradılır, mövcud bazada çatışmayan sütunlar yoxlanılır. Standart baza `BackEnd/flowershop.db` faylıdır. Demo üçün ayrıca baza seçmək istəyirsinizsə, serveri başlatmazdan əvvəl `$env:DATABASE_URL = 'sqlite:///./demo.db'` təyin edin. Real bazanı yeniləməzdən əvvəl ehtiyat nüsxə götürün.

### 2. Mağaza

```powershell
Set-Location frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

[Florè-ni açın](http://127.0.0.1:5173/). Vite lokal `/api` sorğularını 8000 portuna ötürür. Kataloq şəkilləri `frontend/public/images/flowers` qovluğundadır. Şirkət məhsulları serverdən yüklənir. Giriş, endirim, sifariş, əlaqə və buket planını yoxlayarkən hər iki proses işləməlidir.

## Arxitektura

| Hissə | Texnologiya və məsuliyyət |
| --- | --- |
| Mağaza | React, TypeScript, Vite, CSS və Lucide. `frontend/src/App.tsx` səhifələri və sifarişi idarə edir. `?view=catalog` kimi ünvanlar birbaşa açılır. |
| Mətn və görünüş | Azərbaycan dili ilkin seçimdir. `i18n.tsx`, `locales.ts` və `locale.ts` dil seçimini, məhsul adlarını, sabit yazıları və bildirişləri idarə edir. Açıq və tünd mövzular CSS dəyişənlərini paylaşır. |
| Hesab | `Auth.tsx`, `favorites.tsx`, `useShopCart.ts`, `useBouquetDraft.ts` və `pages/`. Qonaq səbəti giriş zamanı alıcının bu brauzerdəki səbəti ilə birləşir. Hesabdan çıxanda başqa istifadəçi onun səbətini görmür. |
| API | FastAPI və Pydantic sorğuları yoxlayır. `BackEnd/app/main.py` əsas əməliyyatları, `routers/` mağaza, şirkət, hesab, sifariş və dəstək əməliyyatlarını birləşdirir. |
| Saxlama | SQLAlchemy və SQLite. `models.py` cədvəlləri, `migrate.py` uyğunluq dəyişikliklərini, `seed.py` ilkin kataloqu və endirim pillələrini idarə edir. |
| Giriş və icazələr | bcrypt, JWT və serverdə rol yoxlamaları. Müştəri öz sifarişlərini, şirkət öz məhsullarının sifarişlərini, idarəçi ümumi siyahını görür. |
| Hesablama | `pricing.py` qiymət və çatdırılmanı qəpiklə hesablayır. `loyalty.py` endirimi, `order_flow.py` icazəli status dəyişikliklərini müəyyən edir. |

### Sifariş necə qeydə alınır

1. Əsas kataloqun 15 gülü sabit ID-lərlə tanınır. `GET /catalog/products` mağaza adlarını və təsdiqlənmiş şirkətlərin satışdakı məhsullarını qaytarır. Büdcə köməkçisi `POST /assistant/recommend` ilə 4–500 AZN aralığında mövcud seçimlərə əsaslanan təklif verir.
2. Buket studiyası `POST /bouquet-plans` ilə gül siyahısı, miqdar, üslub, forma, qablaşdırma və qeydləri saxlayır. Versiyanı bərpa etmək mümkündür. Düzəlişlər qaydalarla emal olunur. Şəkil generasiyası və dekor xidməti yoxdur.
3. `POST /pricing/quote` məhsulun qiymətini serverdə tapır. Mərkəzi Bakı üçün endirimdən əvvəlki gül məbləği 100 AZN-ə çatanda çatdırılma pulsuzdur. Aşağı məbləğlərdə 10 AZN, ətraf ərazilərdə 25 AZN tətbiq olunur.
4. `POST /orders/request` qiyməti təkrar hesablayır. Gözlənilən yekun dəyişibsə, yaxud planın gülləri və sayları uyğun gəlmirsə, server 409 qaytarır. Eyni plan ikinci sifarişə bağlanmır. Sifarişdə qiymət, alıcı, ünvan, vaxt, təbrik və varsa buket planı saxlanır.
5. Alıcı `GET /orders` vasitəsilə tarixçəni görür. Təsdiq gözləyən və yeni qəbul edilmiş sifarişi ləğv edə bilər. Şirkət yalnız bütün məhsulları özünə aid olan sifarişin mərhələsini dəyişə bilər. Qarışıq sifarişi idarəçi idarə edir.
6. Endirim pilləsi çatdırılmış və tamamlanmış sifarişlərdəki güllərin endirimdən əvvəlki məbləğinə görə hesablanır. Çatdırılma haqqı, ləğv edilmiş və geri qaytarılmış sifarişlər hesaba alınmır. Qeydiyyatdan sonra 2%, 300 AZN-dən çox alışa 5%, 650 AZN-dən çox alışa 10%, 1000 AZN-dən çox alışa 15% endirim tətbiq olunur.

## Konfiqurasiya və real istifadənin sərhədləri

Nümunələr `BackEnd/.env.example` və `frontend/.env.example` fayllarındadır. Yalnız lazım olan dəyərləri eyni qovluqdakı şəxsi `.env` faylına yazın. Mövcud faylı əvəz etməyin. Server dəyişiklikləri üçün prosesi yenidən başladın. Frontend dəyişikliklərindən sonra saytı yenidən yığın.

- **Sessiyalar.** Lokal sınaqda `SECRET_KEY` verilməsə, server müvəqqəti açar yaradır və yenidən başladıqda əvvəlki sessiyalar etibarsız olur. İstehsalda `APP_ENV=production` və ən azı 32 simvolluq təsadüfi, sabit `SECRET_KEY` tələb olunur. `VITE_` prefiksli sahələr brauzerə açıqdır. Onlara məxfi açar yazmayın.
- **İdarəçi.** İlkin yaradılış üçün serverdə `ADMIN_EMAIL` və `ADMIN_PASSWORD` təyin edin. Ayrı e-poçt ünvanından istifadə edin. İlkin giriş yoxlanandan sonra həmin dəyişənləri server mühitindən yığışdırmaq olar. Şirkət müraciəti təsdiqlənənədək şirkət hesabına giriş açılmır.
- **Google.** Eyni OAuth veb müştəri identifikatorunu `GOOGLE_CLIENT_ID` və `VITE_GOOGLE_CLIENT_ID` sahələrinə yazın. Saytın ünvanını icazəli mənbələrə daxil edin. Konfiqurasiya yoxdursa Google düyməsi gizlidir.
- **Şifrə bərpası.** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` və `SMTP_SECURITY` lazımdır. 465 portunda `ssl`, 587 portunda `starttls` istifadə olunur. Bərpa kodu 10 dəqiqə və ən çox 5 cəhd üçün keçərlidir.
- **Əlaqə.** Forma müraciəti idarəçinin “Mesajlar” bölməsinə yazır. Rəsmi telefon, e-poçt və sosial şəbəkə ünvanları üçün frontend nümunəsindəki ictimai sahələri doldurun. `HOUSE_STORE_NAME` əsas mağazanın adıdır.
- **Çatdırılma və ödəniş.** Sifariş sorğusunu əməkdaş təsdiqləyir. Ödəniş təhvil zamanı nağddır. Bank, kuryer, SMS və avtomatik göndəriş inteqrasiyaları yoxdur. Təqvim faylını cihazın təqviminə əlavə etdikdən sonra xatırlatmanı cihaz göstərir.
- **Yayım.** `frontend/dist` statik fayllarını HTTPS ilə yayımlayın. `/api` prefiksini çıxaran əks proksi qurun və ya `VITE_API_URL` təyin edin. Ayrı domenlərdə `CORS_ORIGINS` icazəli ünvanların vergüllə ayrılmış siyahısıdır. Bazanın və yüklənmiş faylların davamlı saxlanmasını, giriş icazələrini və bərpanı yoxlayın. Sorğu limitləri hər server prosesində ayrıca işləyir. Səbət brauzerdə saxlanır və cihazlar arasında sinxronlaşmır.

## Yoxlamalar

Layihənin kökündən başlayın. `check_checkout.py` ayrıca müvəqqəti bazada qeydiyyat, giriş, icazələr, plan versiyaları, qiymət, tarixçə və ləğv sınağı keçirir.

```powershell
npm run typecheck --prefix frontend
npm run lint --prefix frontend
npm run build --prefix frontend
Set-Location BackEnd
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q tests
.\.venv\Scripts\python.exe -m pyflakes app tests check_checkout.py
.\.venv\Scripts\python.exe -m ruff check app tests check_checkout.py
.\.venv\Scripts\python.exe check_checkout.py
```
