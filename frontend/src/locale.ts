export type Locale = "az" | "ru" | "en";

const messages: Record<string, Record<Exclude<Locale, "az">, string>> = {
  "Güllər": { ru: "Цветы", en: "Flowers" }, "Xidmətlər": { ru: "Услуги", en: "Services" }, "Dekor": { ru: "Декор", en: "Decor" }, "Çatdırılma": { ru: "Доставка", en: "Delivery" },
  "Hesab": { ru: "Аккаунт", en: "Account" }, "Özəl günlər": { ru: "Особые даты", en: "Special dates" }, "Süni intellekt köməkçisi": { ru: "AI-помощник", en: "AI assistant" }, "Statuslar": { ru: "Статус и бонусы", en: "Loyalty" }, "Sevimlilər": { ru: "Избранное", en: "Favorites" }, "Daxil ol": { ru: "Войти", en: "Sign in" }, "Qeydiyyatdan keç": { ru: "Зарегистрироваться", en: "Create account" }, "Hesabdan çıx": { ru: "Выйти", en: "Sign out" }, "Səbəti aç": { ru: "Открыть корзину", en: "Open cart" }, "Menyunu aç": { ru: "Открыть меню", en: "Open menu" },
  "BAKI · FƏRDİ GÜL SEÇİMİ": { ru: "БАКУ · ВАШ ВЫБОР ЦВЕТОВ", en: "BAKU · YOUR FLOWER SELECTION" }, "Hədiyyə": { ru: "Подарок", en: "A gift" }, "hiss kimi.": { ru: "как чувство.", en: "that feels like you." }, "Gülləri seç, sayını özün müəyyən et.": { ru: "Выберите цветы и их количество.", en: "Choose your flowers and set the quantity." }, "Gülləri kəşf et": { ru: "Выбрать цветы", en: "Explore flowers" }, "Köməkçi ilə seç": { ru: "Выбрать с помощником", en: "Choose with assistant" }, "öz seçimin.": { ru: "твой выбор.", en: "your choice." }, "öz hekayən.": { ru: "твоя история.", en: "your story." }, "Hazır buket yox.": { ru: "Не готовый букет.", en: "Not a premade bouquet." }, "Sənin seçimin.": { ru: "Твой выбор.", en: "Made by you." }, "15 fərdi gül · miqdarı özün müəyyən et": { ru: "15 отдельных цветов · выберите количество", en: "15 individual flowers · choose your quantity" },
  "NECƏ İŞLƏYİR": { ru: "КАК ЭТО РАБОТАЕТ", en: "HOW IT WORKS" }, "Hədiyyəni sadələşdirən": { ru: "Подарок в три", en: "Gifting in" }, "üç addım.": { ru: "простых шага.", en: "three simple steps." }, "Seç": { ru: "Выберите", en: "Choose" }, "Yarat": { ru: "Создайте", en: "Create" }, "Planla": { ru: "Запланируйте", en: "Plan" }, "Kataloqdan sevdiyin gülləri və sayını seç.": { ru: "Выберите любимые цветы и их количество.", en: "Choose your favorite flowers and quantities." }, "Səbətdə öz kompozisiyanı formalaşdır.": { ru: "Соберите композицию в корзине.", en: "Build your arrangement in the cart." }, "Özəl günləri yadda saxla, vaxtında xatırla.": { ru: "Сохраните важные даты и получайте напоминания.", en: "Save special dates and get reminders in time." },
  "FƏRDİ GÜL KATALOQU": { ru: "КАТАЛОГ ЦВЕТОВ", en: "FLOWER CATALOG" }, "Öz seçimini": { ru: "Создай свой", en: "Make it" }, "yarat.": { ru: "выбор.", en: "your own." }, "Hər gül bir ədəd üçün qiymətləndirilir. Miqdarını sərbəst müəyyən et, cəm avtomatik hesablanacaq.": { ru: "Цена указана за один цветок. Выберите количество — сумма рассчитается автоматически.", en: "Price is per stem. Choose a quantity and the total updates automatically." }, "Gül axtar": { ru: "Найти цветок", en: "Search flowers" }, "Hamısı": { ru: "Все", en: "All" }, "Nəticə tapılmadı": { ru: "Ничего не найдено", en: "No results found" }, "Axtarışı və ya əhval filtrini dəyişin.": { ru: "Измените запрос или фильтр настроения.", en: "Try another search or mood filter." }, "Büdcən var?": { ru: "Есть бюджет?", en: "Have a budget?" }, "Köməkçi ilə seç": { ru: "Выбрать с помощником", en: "Choose with assistant" }, " / ədəd": { ru: " / шт.", en: " / stem" }, "sayı azalt": { ru: "уменьшить количество", en: "decrease quantity" }, "səbətə əlavə et": { ru: "добавить в корзину", en: "add to cart" }, "sevimlilərə əlavə et": { ru: "добавить в избранное", en: "add to favorites" },
  "Xəta baş verdi": { ru: "Произошла ошибка", en: "Something went wrong" }, "Serverə qoşulmaq olmur. Backend işləyir?": { ru: "Не удаётся подключиться к серверу. Проверьте соединение.", en: "Cannot connect to the server. Check your connection." }, "Google ilə giriş hazırda əlçatan deyil.": { ru: "Вход через Google сейчас недоступен.", en: "Google sign-in is currently unavailable." }, "Parol": { ru: "Пароль", en: "Password" }, "Parolu təsdiqlə": { ru: "Подтвердите пароль", en: "Confirm password" }, "Ad, soyad": { ru: "Имя и фамилия", en: "Full name" }, "Telefon": { ru: "Телефон", en: "Phone" }, "E-poçt": { ru: "Электронная почта", en: "Email" }, "Ən azı 8 simvol": { ru: "Не менее 8 символов", en: "At least 8 characters" }, "Daxil olunur…": { ru: "Выполняется вход…", en: "Signing in…" }, "Hesab yaradılır…": { ru: "Создаём аккаунт…", en: "Creating account…" },
  "Kataloqa qayıt": { ru: "Вернуться в каталог", en: "Back to catalog" }, "Üslub": { ru: "Стиль", en: "Style" }, "Forma": { ru: "Форма", en: "Shape" }, "Qablaşdırma": { ru: "Упаковка", en: "Wrapping" }, "Rəng tonu": { ru: "Цветовая гамма", en: "Color tone" }, "Preview yarat": { ru: "Создать превью", en: "Create preview" }, "Yenidən yarat": { ru: "Создать заново", en: "Regenerate" }, "Yadda saxla": { ru: "Сохранить", en: "Save" }, "Əvvəlki versiyaya qayıt": { ru: "Вернуться к прошлой версии", en: "Restore previous version" }, "Səbətə əlavə et": { ru: "Добавить в корзину", en: "Add to cart" }, "Kompozisiya düzəlişi": { ru: "Пожелания к композиции", en: "Arrangement instructions" }, "Məsələn: lenti tünd bordo et": { ru: "Например: сделай ленту тёмно-бордовой", en: "For example: make the ribbon deep burgundy" }, "AI Buket Studiyası": { ru: "AI-студия букетов", en: "AI Bouquet Studio" }, "Bu görüntü AI tərəfindən yaradılmış vizual önizləmədir.": { ru: "Это визуальное превью, созданное ИИ.", en: "This is an AI-generated visual preview." },
  "Səbətiniz boşdur.": { ru: "Корзина пуста.", en: "Your cart is empty." }, "Əvvəlcə kompozisiyanız üçün gülləri seçin.": { ru: "Сначала выберите цветы для композиции.", en: "Choose flowers for your arrangement first." }, "Sifariş sorğusu": { ru: "Запрос на заказ", en: "Order request" }, "1. Əlaqə məlumatları": { ru: "1. Контактные данные", en: "1. Contact details" }, "2. Çatdırılma": { ru: "2. Доставка", en: "2. Delivery" }, "3. Təbrik kartı": { ru: "3. Открытка", en: "3. Greeting card" }, "Adınız": { ru: "Ваше имя", en: "Your name" }, "Alıcının adı": { ru: "Имя получателя", en: "Recipient name" }, "Ünvan": { ru: "Адрес", en: "Address" }, "Ərazini seçin": { ru: "Выберите район", en: "Select delivery area" }, "Mərkəzi Bakı rayonları": { ru: "Центральные районы Баку", en: "Central Baku districts" }, "Bakı ətrafı, Abşeron, Sumqayıt, Xırdalan": { ru: "Пригород Баку, Абшерон, Сумгаит, Хырдалан", en: "Baku outskirts, Absheron, Sumqayit, Khirdalan" }, "Tarix": { ru: "Дата", en: "Date" }, "Vaxt aralığı": { ru: "Время доставки", en: "Delivery time" }, "Dəqiqləşdiriləcək": { ru: "Уточняется", en: "To be confirmed" }, "Mesajın": { ru: "Текст открытки", en: "Card message" }, "SİFARİŞ XÜLASƏSİ": { ru: "ИТОГО ЗАКАЗА", en: "ORDER SUMMARY" }, "Aralıq cəm": { ru: "Промежуточный итог", en: "Subtotal" }, "Çatdırılma": { ru: "Доставка", en: "Delivery" }, "Yekun": { ru: "Итого", en: "Total" }, "Ödəniş": { ru: "Оплата", en: "Payment" }, "Onlayn ödəniş hələ aktiv deyil.": { ru: "Онлайн-оплата пока недоступна.", en: "Online payment is not available yet." }, "Sorğunu təsdiqlə": { ru: "Подтвердить запрос", en: "Submit request" }, "Sorğu göndərilir…": { ru: "Отправляем запрос…", en: "Submitting request…" }, "Sifarişi tamamla": { ru: "Перейти к заказу", en: "Continue to order" }, "Cəmi": { ru: "Итого", en: "Total" },
  "Ötmək üçün toxunun": { ru: "Нажмите, чтобы пропустить", en: "Tap to skip" }, "Florè açılış ekranını ötür": { ru: "Пропустить заставку Florè", en: "Skip Florè intro" },
};

const originalText = new WeakMap<Text, string>();
const originalAttributes = new WeakMap<Element, Map<string, string>>();

function translateText(value: string, locale: Locale): string {
  const exact = messages[value.trim()];
  if (locale === "az") return value;
  if (exact) return value.replace(value.trim(), exact[locale]);
  return value;
}

export function applyLocale(root: ParentNode, locale: Locale) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const text = node as Text;
    if (!originalText.has(text)) originalText.set(text, text.data);
    const translated = translateText(originalText.get(text) || "", locale);
    if (text.data !== translated) text.data = translated;
  }
  const attrs = ["placeholder", "aria-label", "title"];
  root.querySelectorAll<Element>("input,textarea,button,[aria-label],[title]").forEach((element) => {
    let saved = originalAttributes.get(element);
    if (!saved) { saved = new Map(); originalAttributes.set(element, saved); }
    attrs.forEach((attribute) => {
      const current = element.getAttribute(attribute);
      if (current !== null && !saved!.has(attribute)) saved!.set(attribute, current);
      const source = saved!.get(attribute);
      if (source !== undefined) {
        const translated = translateText(source, locale);
        if (current !== translated) element.setAttribute(attribute, translated);
      }
    });
  });
}
