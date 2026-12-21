export type Locale = "az" | "ru" | "en";

const messages: Record<string, Record<Exclude<Locale, "az">, string>> = {
  "Şirkət kimi qeydiyyat": { ru: "Регистрация компании", en: "Register a company" },
  "Şirkət kimi qoşul": { ru: "Стать партнёром", en: "Become a partner" },
  "Şirkət qeydiyyatı": { ru: "Регистрация компании", en: "Company registration" },
  "Müraciət göndər": { ru: "Подать заявку", en: "Submit application" },
  "Mağazaya qayıt": { ru: "Вернуться в магазин", en: "Return to store" },
  "Sifarişi təsdiqlə": { ru: "Подтвердить заказ", en: "Confirm order" },
  "Hesablanır…": { ru: "Идёт расчёт…", en: "Calculating…" },
  "Qiyməti yenidən hesabla": { ru: "Пересчитать сумму", en: "Recalculate total" },
  "Ad və soyadınızı daxil edin.": { ru: "Введите имя и фамилию.", en: "Enter your full name." },
  "Telefon nömrənizi daxil edin.": { ru: "Введите номер телефона.", en: "Enter your phone number." },
  "Alıcının adını daxil edin.": { ru: "Введите имя получателя.", en: "Enter the recipient’s name." },
  "Çatdırılma ünvanını ətraflı yazın.": { ru: "Укажите полный адрес доставки.", en: "Enter the full delivery address." },
  "Çatdırılma ərazisini seçin.": { ru: "Выберите зону доставки.", en: "Choose a delivery area." },
  "Yenilə": { ru: "Обновить", en: "Refresh" },
  "Daha əvvəlki sifarişlər": { ru: "Более ранние заказы", en: "Older orders" },
  "Daha yeni sifarişlər": { ru: "Более новые заказы", en: "Newer orders" },
  "Bütün sifarişlər": { ru: "Все заказы", en: "All orders" },
  "Güllər": { ru: "Цветы", en: "Flowers" }, "Xidmətlər": { ru: "Услуги", en: "Services" }, "Dekor": { ru: "Декор", en: "Decor" }, "Çatdırılma": { ru: "Доставка", en: "Delivery" },
  "Hesab": { ru: "Аккаунт", en: "Account" }, "Özəl günlər": { ru: "Особые даты", en: "Special dates" }, "Süni intellekt köməkçisi": { ru: "AI-помощник", en: "AI assistant" }, "Statuslar": { ru: "Статус и бонусы", en: "Loyalty" }, "Sevimlilər": { ru: "Избранное", en: "Favorites" }, "Daxil ol": { ru: "Войти", en: "Sign in" }, "Qeydiyyatdan keç": { ru: "Зарегистрироваться", en: "Create account" }, "Hesabdan çıx": { ru: "Выйти", en: "Sign out" }, "Səbəti aç": { ru: "Открыть корзину", en: "Open cart" }, "Menyunu aç": { ru: "Открыть меню", en: "Open menu" },
  "BAKI · FƏRDİ GÜL SEÇİMİ": { ru: "БАКУ · ВАШ ВЫБОР ЦВЕТОВ", en: "BAKU · YOUR FLOWER SELECTION" }, "Hədiyyə": { ru: "Подарок", en: "A gift" }, "hiss kimi.": { ru: "как чувство.", en: "that feels like you." }, "Gülləri seç, sayını özün müəyyən et.": { ru: "Выберите цветы и их количество.", en: "Choose your flowers and set the quantity." }, "Gülləri kəşf et": { ru: "Выбрать цветы", en: "Explore flowers" }, "Köməkçi ilə seç": { ru: "Выбрать с помощником", en: "Choose with assistant" }, "öz seçimin.": { ru: "твой выбор.", en: "your choice." }, "öz hekayən.": { ru: "твоя история.", en: "your story." }, "Hazır buket yox.": { ru: "Не готовый букет.", en: "Not a premade bouquet." }, "Sənin seçimin.": { ru: "Твой выбор.", en: "Made by you." }, "15 fərdi gül · miqdarı özün müəyyən et": { ru: "15 отдельных цветов · выберите количество", en: "15 individual flowers · choose your quantity" },
  "NECƏ İŞLƏYİR": { ru: "КАК ЭТО РАБОТАЕТ", en: "HOW IT WORKS" }, "Hədiyyəni sadələşdirən": { ru: "Подарок в три", en: "Gifting in" }, "üç addım.": { ru: "простых шага.", en: "three simple steps." }, "Seç": { ru: "Выберите", en: "Choose" }, "Yarat": { ru: "Создайте", en: "Create" }, "Planla": { ru: "Запланируйте", en: "Plan" }, "Kataloqdan sevdiyin gülləri və sayını seç.": { ru: "Выберите любимые цветы и их количество.", en: "Choose your favorite flowers and quantities." }, "Səbətdə öz kompozisiyanı formalaşdır.": { ru: "Соберите композицию в корзине.", en: "Build your arrangement in the cart." }, "Özəl günləri yadda saxla, vaxtında xatırla.": { ru: "Сохраните важные даты и получайте напоминания.", en: "Save special dates and get reminders in time." },
  "FƏRDİ GÜL KATALOQU": { ru: "КАТАЛОГ ЦВЕТОВ", en: "FLOWER CATALOG" }, "Öz seçimini": { ru: "Создай свой", en: "Make it" }, "yarat.": { ru: "выбор.", en: "your own." }, "Hər gül bir ədəd üçün qiymətləndirilir. Miqdarını sərbəst müəyyən et, cəm avtomatik hesablanacaq.": { ru: "Цена указана за один цветок. Выберите количество — сумма рассчитается автоматически.", en: "Price is per stem. Choose a quantity and the total updates automatically." }, "Gül axtar": { ru: "Найти цветок", en: "Search flowers" }, "Hamısı": { ru: "Все", en: "All" }, "Nəticə tapılmadı": { ru: "Ничего не найдено", en: "No results found" }, "Axtarışı və ya əhval filtrini dəyişin.": { ru: "Измените запрос или фильтр настроения.", en: "Try another search or mood filter." }, "Büdcən var?": { ru: "Есть бюджет?", en: "Have a budget?" }, " / ədəd": { ru: " / шт.", en: " / stem" }, "sayı azalt": { ru: "уменьшить количество", en: "decrease quantity" }, "səbətə əlavə et": { ru: "добавить в корзину", en: "add to cart" }, "sevimlilərə əlavə et": { ru: "добавить в избранное", en: "add to favorites" },
  "Xəta baş verdi": { ru: "Произошла ошибка", en: "Something went wrong" }, "Serverə qoşulmaq olmur. Backend işləyir?": { ru: "Не удаётся подключиться к серверу. Проверьте соединение.", en: "Cannot connect to the server. Check your connection." }, "Google ilə giriş hazırda əlçatan deyil.": { ru: "Вход через Google сейчас недоступен.", en: "Google sign-in is currently unavailable." }, "Parol": { ru: "Пароль", en: "Password" }, "Parolu təsdiqlə": { ru: "Подтвердите пароль", en: "Confirm password" }, "Ad, soyad": { ru: "Имя и фамилия", en: "Full name" }, "Telefon": { ru: "Телефон", en: "Phone" }, "E-poçt": { ru: "Электронная почта", en: "Email" }, "Ən azı 8 simvol": { ru: "Не менее 8 символов", en: "At least 8 characters" }, "Daxil olunur…": { ru: "Выполняется вход…", en: "Signing in…" }, "Hesab yaradılır…": { ru: "Создаём аккаунт…", en: "Creating account…" },
  "Kataloqa qayıt": { ru: "Вернуться в каталог", en: "Back to catalog" }, "Üslub": { ru: "Стиль", en: "Style" }, "Forma": { ru: "Форма", en: "Shape" }, "Qablaşdırma": { ru: "Упаковка", en: "Wrapping" }, "Rəng tonu": { ru: "Цветовая гамма", en: "Color tone" }, "Yadda saxla": { ru: "Сохранить", en: "Save" }, "Əvvəlki versiyaya qayıt": { ru: "Вернуться к прошлой версии", en: "Restore previous version" }, "Səbətə əlavə et": { ru: "Добавить в корзину", en: "Add to cart" }, "Kompozisiya düzəlişi": { ru: "Пожелания к композиции", en: "Arrangement instructions" }, "Məsələn: lenti tünd bordo et": { ru: "Например: сделай ленту тёмно-бордовой", en: "For example: make the ribbon deep burgundy" },
  "Səbətiniz boşdur.": { ru: "Корзина пуста.", en: "Your cart is empty." }, "Əvvəlcə kompozisiyanız üçün gülləri seçin.": { ru: "Сначала выберите цветы для композиции.", en: "Choose flowers for your arrangement first." }, "Sifariş sorğusu": { ru: "Запрос на заказ", en: "Order request" }, "1. Əlaqə məlumatları": { ru: "1. Контактные данные", en: "1. Contact details" }, "2. Çatdırılma": { ru: "2. Доставка", en: "2. Delivery" }, "3. Təbrik kartı": { ru: "3. Открытка", en: "3. Greeting card" }, "Adınız": { ru: "Ваше имя", en: "Your name" }, "Alıcının adı": { ru: "Имя получателя", en: "Recipient name" }, "Ünvan": { ru: "Адрес", en: "Address" }, "Ərazini seçin": { ru: "Выберите район", en: "Select delivery area" }, "Mərkəzi Bakı rayonları": { ru: "Центральные районы Баку", en: "Central Baku districts" }, "Bakı ətrafı, Abşeron, Sumqayıt, Xırdalan": { ru: "Пригород Баку, Абшерон, Сумгаит, Хырдалан", en: "Baku outskirts, Absheron, Sumqayit, Khirdalan" }, "Tarix": { ru: "Дата", en: "Date" }, "Vaxt aralığı": { ru: "Время доставки", en: "Delivery time" }, "Dəqiqləşdiriləcək": { ru: "Уточняется", en: "To be confirmed" }, "Mesajın": { ru: "Текст открытки", en: "Card message" }, "SİFARİŞ XÜLASƏSİ": { ru: "ИТОГО ЗАКАЗА", en: "ORDER SUMMARY" }, "Aralıq cəm": { ru: "Промежуточный итог", en: "Subtotal" }, "Yekun": { ru: "Итого", en: "Total" }, "Ödəniş": { ru: "Оплата", en: "Payment" }, "Onlayn ödəniş hələ aktiv deyil.": { ru: "Онлайн-оплата пока недоступна.", en: "Online payment is not available yet." }, "Sorğunu təsdiqlə": { ru: "Подтвердить запрос", en: "Submit request" }, "Sorğu göndərilir…": { ru: "Отправляем запрос…", en: "Submitting request…" }, "Sifarişi tamamla": { ru: "Перейти к заказу", en: "Continue to order" }, "Cəmi": { ru: "Итого", en: "Total" },
  "Ötmək üçün toxunun": { ru: "Нажмите, чтобы пропустить", en: "Tap to skip" }, "Florè açılış ekranını ötür": { ru: "Пропустить заставку Florè", en: "Skip Florè intro" },
  "Buket studiyası": { ru: "Студия букетов", en: "Bouquet studio" },
  "Buket planı": { ru: "План букета", en: "Bouquet plan" },
  "Planı yenilə": { ru: "Обновить план", en: "Update plan" },
  "Planı yarat": { ru: "Создать план", en: "Create plan" },
  "Planı redaktə et": { ru: "Изменить план", en: "Edit plan" },
  "Plansız davam et": { ru: "Продолжить без плана", en: "Continue without plan" },
  "Lentin rəngi": { ru: "Цвет ленты", en: "Ribbon color" },
  "Güllər və ya miqdar dəyişib. Planı yenilə və ya plansız davam et.": { ru: "Цветы или их количество изменились. Обновите план или продолжите без него.", en: "The selection or quantity has changed. Update the plan or continue without it." },
  "Seçilmiş güllər": { ru: "Выбранные цветы", en: "Selected flowers" },
  "Versiyalar": { ru: "Версии", en: "Versions" },
  "Düzəlişi tətbiq et": { ru: "Применить изменения", en: "Apply changes" },
  "Sifarişə keç": { ru: "Перейти к заказу", en: "Continue to checkout" },
  "Seçim dəyişib. Yeni planı təsdiqlə.": { ru: "Выбор изменился. Подтвердите новый план.", en: "Your selection changed. Confirm the new plan." },
  "Üslubu, formanı və qablaşdırmanı seç. Florist buketi seçdiyin güllərlə hazırlayacaq.": { ru: "Выберите стиль, форму и упаковку. Флорист соберёт букет из выбранных цветов.", en: "Choose a style, shape and wrapping. The florist will arrange your selected flowers." },
  "Buket planı hazırdır.": { ru: "План букета готов.", en: "Your bouquet plan is ready." },
  "Plan yadda saxlanıldı.": { ru: "План сохранён.", en: "Plan saved." },
  "Düzəliş plana əlavə edildi.": { ru: "Изменения внесены.", en: "Plan updated." },
  "Versiya bərpa edildi.": { ru: "Версия восстановлена.", en: "Version restored." },
  "Gözlə…": { ru: "Подождите…", en: "Please wait…" },
  "Hələ seçim yoxdur.": { ru: "Цветы ещё не выбраны.", en: "No flowers selected yet." },
  "Romantik": { ru: "Романтический", en: "Romantic" },
  "Klassik": { ru: "Классический", en: "Classic" },
  "Zərif": { ru: "Нежный", en: "Delicate" },
  "Dramatik": { ru: "Выразительный", en: "Dramatic" },
  "Pastel": { ru: "Пастельный", en: "Pastel" },
  "Minimal": { ru: "Минимализм", en: "Minimal" },
  "Modern": { ru: "Современный", en: "Modern" },
  "Premium": { ru: "Премиум", en: "Premium" },
  "Dairəvi": { ru: "Круглая", en: "Round" },
  "Uzunsov": { ru: "Вытянутая", en: "Elongated" },
  "Sərbəst": { ru: "Свободная", en: "Freeform" },
  "Kaskad": { ru: "Каскад", en: "Cascade" },
  "Lentli": { ru: "С лентой", en: "Ribbon" },
  "Sadə kağız": { ru: "Простая бумага", en: "Plain paper" },
  "Premium mat kağız": { ru: "Матовая бумага премиум", en: "Premium matte paper" },
  "Qablaşdırmasız": { ru: "Без упаковки", en: "No wrapping" },
  "Krem": { ru: "Кремовый", en: "Cream" },
  "Pudra çəhrayısı": { ru: "Пудровый", en: "Powder pink" },
  "Təbii": { ru: "Натуральный", en: "Natural" },
  "Tünd bordo": { ru: "Тёмно-бордовый", en: "Deep burgundy" },
  "Parlaq": { ru: "Яркий", en: "Vibrant" },
  "Yumşaq": { ru: "Мягкий", en: "Soft" },
  "Qırmızı": { ru: "Красный", en: "Red" },
  "Çəhrayı": { ru: "Розовый", en: "Pink" },
  "Ağ": { ru: "Белый", en: "White" },
  "Sarı": { ru: "Жёлтый", en: "Yellow" },
  "Narıncı": { ru: "Оранжевый", en: "Orange" },
  "Bənövşəyi": { ru: "Фиолетовый", en: "Purple" },
  "Mavi-ağ": { ru: "Голубой с белым", en: "Blue & white" },
  "Ağ-sarı": { ru: "Бело-жёлтый", en: "White & yellow" },
  "Açıq çəhrayı": { ru: "Светло-розовый", en: "Light pink" },
  "Qızılgül": { ru: "Роза", en: "Rose" },
  "Lalə": { ru: "Тюльпан", en: "Tulip" },
  "Pion": { ru: "Пион", en: "Peony" },
  "Eustoma": { ru: "Эустома", en: "Eustoma" },
  "Qladiolus": { ru: "Гладиолус", en: "Gladiolus" },
  "Zambaq": { ru: "Лилия", en: "Lily" },
  "Yasəmən": { ru: "Сирень", en: "Lilac" },
  "Gerbera": { ru: "Гербера", en: "Gerbera" },
  "Xrizantema": { ru: "Хризантема", en: "Chrysanthemum" },
  "Iris": { ru: "Ирис", en: "Iris" },
  "Hortensiya": { ru: "Гортензия", en: "Hydrangea" },
  "Papatya": { ru: "Ромашка", en: "Daisy" },
  "Alstromeriya": { ru: "Альстромерия", en: "Alstroemeria" },
  "Orxideya": { ru: "Орхидея", en: "Orchid" },
  "Gipsofila": { ru: "Гипсофила", en: "Gypsophila" },
  "Florè · Bakı": { ru: "Florè · Баку", en: "Florè · Baku" },
  "Gül seçimi, özəl günlər və düşünülmüş detallar": { ru: "Выбор цветов, особые даты и продуманные детали", en: "Flower selection, special dates, and thoughtful details" },
  "Kataloqa keç": { ru: "Перейти в каталог", en: "Go to catalog" },
  "Hər hissin": { ru: "У каждого чувства", en: "Every feeling" },
  "öz çiçəyi var.": { ru: "есть свой цветок.", en: "has its flower." },
  "Sevdiyin gülləri seç, miqdarını müəyyən et. Florè seçimini sənin üçün sadə və yaddaqalan edir.": { ru: "Выберите любимые цветы и их количество. Florè делает выбор простым и запоминающимся.", en: "Pick your favorite flowers and choose the quantity. Florè makes your selection simple and memorable." },
  "FƏRDİ SEÇİM · BAKI": { ru: "ИНДИВИДУАЛЬНЫЙ ВЫБОР · БАКУ", en: "CUSTOM SELECTION · BAKU" },
  "Hər gülün öz hekayəsi var": { ru: "У каждого цветка своя история", en: "Every flower has its own story" },
  "15 gül çeşidi": { ru: "15 видов цветов", en: "15 flower varieties" },
  "Hər məhsulun öz fotosu və qiyməti": { ru: "У каждого цветка своё фото и цена", en: "Each stem has its own photo and price" },
  "Fərdi seçim": { ru: "Свой выбор", en: "Custom selection" },
  "Sayını özün müəyyən et": { ru: "Выбирайте количество сами", en: "Set the exact quantity yourself" },
  "Vacib tarixləri yadda saxla": { ru: "Сохраняйте важные даты", en: "Save your important dates" },
  "ƏHVALA GÖRƏ SEÇİM": { ru: "ВЫБОР ПО НАСТРОЕНИЮ", en: "SHOP BY MOOD" },
  "Hansı əhvalı": { ru: "Какое настроение", en: "Which mood" },
  "göndərirsən?": { ru: "вы дарите?", en: "are you sending?" },
  "Romantik, minimal və ya parlaq — istədiyin hissdən başla, kataloq səninlə dəyişsin.": { ru: "Романтичный, минималистичный или яркий — начните с чувства, и каталог подстроится под вас.", en: "Romantic, minimal, or vibrant — start with a feeling and let the catalog adapt." },
  "Əhvala görə kəşf et": { ru: "Выбрать по настроению", en: "Explore by mood" },
  "TƏDBİRLƏR ÜÇÜN": { ru: "ДЛЯ МЕРОПРИЯТИЙ", en: "FOR EVENTS" },
  "Bir məkanın": { ru: "Свой ритм", en: "A space with" },
  "öz ritmi.": { ru: "пространства.", en: "its own rhythm." },
  "Florè komandası toy, yubiley, korporativ görüş və xüsusi günlər üçün çiçək dekorasiyası planlayır.": { ru: "Команда Florè оформляет цветами свадьбы, юбилеи, корпоративные встречи и особые события.", en: "The Florè team designs floral decor for weddings, anniversaries, corporate events, and special days." },
  "Xidmətlərə bax": { ru: "Смотреть услуги", en: "View services" },
  "DEKOR ARXİVİ": { ru: "АРХИВ ДЕКОРА", en: "DECOR ARCHIVE" },
  "Hər detal": { ru: "Каждая деталь —", en: "Every detail" },
  "bir xatirədir.": { ru: "воспоминание.", en: "is a memory." },
  "Qalereyanı aç": { ru: "Открыть галерею", en: "Open gallery" },
  "FLORÈ KÖMƏKÇİSİ": { ru: "ПОМОЩНИК FLORÈ", en: "FLORÈ ASSISTANT" },
  "Qərarsız qalmısansa,": { ru: "Не можете выбрать —", en: "Still deciding?" },
  "birlikdə seçək.": { ru: "подберём вместе.", en: "Let’s choose together." },
  "Büdcəni və hədiyyənin səbəbini yaz. Köməkçi yalnız kataloqumuzdakı güllərlə real məbləğ hesablayır.": { ru: "Укажите бюджет и повод. Помощник подберёт цветы из каталога с точным расчётом суммы.", en: "Enter your budget and occasion. The assistant calculates a real selection from our catalog." },
  "Seçimə başla": { ru: "Начать подбор", en: "Start selection" },
  "Ağıllı büdcə seçimi kataloqdakı qiymətlərə əsasən seçim təklif edir.": { ru: "Умный подбор предлагает варианты на основе цен каталога.", en: "Smart budget selection recommends flowers based on catalog prices." },
  "SƏBƏTİN": { ru: "КОРЗИНА", en: "YOUR CART" },
  "Seçimin": { ru: "Ваш выбор", en: "Your selection" },
  "Səbətiniz hələ boşdur.": { ru: "Ваша корзина пока пуста.", en: "Your cart is still empty." },
  "SİFARİŞ SORĞUSU": { ru: "ЗАПРОС НА ЗАКАЗ", en: "ORDER REQUEST" },
  "Son": { ru: "Последние", en: "Final" },
  "toxunuşlar.": { ru: "штрихи.", en: "touches." },
  "Gül": { ru: "Роза", en: "Rose" },
  "Fil dişi": { ru: "Слоновая кость", en: "Ivory" },
  "Gecə": { ru: "Ночь", en: "Night" },
  "Ərazi seçin": { ru: "Выберите район", en: "Select area" },
  "Çatdırılmada nağd / kartla": { ru: "Наличными или картой при доставке", en: "Cash or card on delivery" },
  "FLORÈ HESAB": { ru: "АККАУНТ FLORÈ", en: "FLORÈ ACCOUNT" },
  "Yenidən xoş gəldin.": { ru: "С возвращением.", en: "Welcome back." },
  "Hesabını yarat.": { ru: "Создайте аккаунт.", en: "Create your account." },
  "Giriş": { ru: "Вход", en: "Sign in" },
  "Qeydiyyat": { ru: "Регистрация", en: "Sign up" },
  "və ya": { ru: "или", en: "or" },
  "BAKI · ÇİÇƏK ATELYESİ": { ru: "БАКУ · ЦВЕТОЧНОЕ АТЕЛЬЕ", en: "BAKU · FLORAL ATELIER" },
  "Gülləri öz zövqünlə seç, hadisəni öz dilinlə bəzə.": { ru: "Выбирайте цветы по своему вкусу и оформляйте события по-своему.", en: "Choose flowers to your taste and style every moment in your own voice." },
  "KƏŞF ET": { ru: "ОТКРЫТЬ", en: "EXPLORE" },
  "MƏLUMAT": { ru: "ИНФОРМАЦИЯ", en: "INFORMATION" },
  "Dekor arxivi": { ru: "Архив декора", en: "Decor archive" },
  "Çatdırılma və ödəniş": { ru: "Доставка и оплата", en: "Delivery & payment" },
  "Əlaqə və sosial hesablar biznes tərəfindən təsdiqləndikdə burada yerləşdiriləcək.": { ru: "Контакты и соцсети появятся здесь после подтверждения.", en: "Contact details and social links will appear here once confirmed." },
  "Yüklənir…": { ru: "Загрузка…", en: "Loading…" },
  "/ ədəd": { ru: "/ шт.", en: "/ stem" },
};

type Translation = { source: string; rendered: string };
const originalText = new WeakMap<Text, Translation>();
const originalAttributes = new WeakMap<Element, Map<string, Translation>>();

// React may reuse the same node when a quantity, total or button label changes.
function translate(current: string, locale: Locale, previous?: Translation): Translation {
  const source = current === previous?.rendered ? previous.source : current;
  const key = source.trim();
  const match = messages[key];
  const rendered = locale !== "az" && match?.[locale] ? source.replace(key, match[locale]) : source;
  return { source, rendered };
}

export function applyLocale(root: ParentNode, locale: Locale) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const text = node as Text;
    const entry = translate(text.data, locale, originalText.get(text));
    originalText.set(text, entry);
    if (text.data !== entry.rendered) text.data = entry.rendered;
  }
  root.querySelectorAll<Element>("[placeholder],[aria-label],[title]").forEach((element) => {
    const saved = originalAttributes.get(element) ?? new Map<string, Translation>();
    originalAttributes.set(element, saved);
    for (const attribute of ["placeholder", "aria-label", "title"]) {
      const current = element.getAttribute(attribute);
      if (current === null) { saved.delete(attribute); continue; }
      const entry = translate(current, locale, saved.get(attribute));
      saved.set(attribute, entry);
      if (current !== entry.rendered) element.setAttribute(attribute, entry.rendered);
    }
  });
}
