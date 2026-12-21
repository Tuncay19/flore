export type Mood = "Romantik" | "Minimal" | "Zərif" | "Parlaq" | "Pastel" | "Klassik" | "Dramatik" | "Yumşaq";

export type Flower = {
  id: number;
  name: string;
  price: number;
  image: string;
  moods: Mood[];
  palette: string;
  story: string;
};

const image = (name: string, extension = "jpg") => `/images/flowers/${name}.${extension}`;

export const moods: Mood[] = ["Romantik", "Minimal", "Zərif", "Parlaq", "Pastel", "Klassik", "Dramatik", "Yumşaq"];

export const flowers: Flower[] = [
  { id: 1, name: "Qızılgül", price: 4, image: image("qizilgul", "webp"), moods: ["Romantik", "Klassik", "Dramatik"], palette: "Qırmızı", story: "Qırmızı ləçəkləri ilə buketin mərkəzində seçilir. Ağ eustoma ilə aydın rəng kontrastı yaradır." },
  { id: 2, name: "Lalə", price: 4, image: image("lale", "jpeg"), moods: ["Minimal", "Parlaq", "Pastel"], palette: "Çəhrayı", story: "Çəhrayı lalələri eyni uzunluqda düzərək sadə, yığcam buket hazırlamaq olar." },
  { id: 3, name: "Pion", price: 6, image: image("pion", "jpeg"), moods: ["Romantik", "Pastel", "Zərif"], palette: "Pudra çəhrayısı", story: "İri, qat-qat ləçəkli pion az sayda güllə də buketə həcm verir." },
  { id: 4, name: "Eustoma", price: 8, image: image("eustoma", "jpeg"), moods: ["Zərif", "Minimal", "Yumşaq"], palette: "Ağ", story: "Ağ çiçəkləri və qönçələri tünd rəngli güllər arasında yumşaq keçid yaradır." },
  { id: 5, name: "Qladiolus", price: 7, image: image("qladiolus", "jpeg"), moods: ["Dramatik", "Parlaq", "Klassik"], palette: "Çəhrayı", story: "Uzun saplaq boyunca düzülən çiçəklər uzunsov buketlər üçün əlverişlidir." },
  { id: 6, name: "Zambaq", price: 8, image: image("zambaq"), moods: ["Klassik", "Zərif", "Yumşaq"], palette: "Çəhrayı", story: "Xallı çəhrayı ləçəkləri və açıq çiçək forması buketdə diqqəti cəlb edir." },
  { id: 7, name: "Yasəmən", price: 4, image: image("yasemen"), moods: ["Yumşaq", "Pastel", "Romantik"], palette: "Bənövşəyi", story: "Xırda çiçək salxımları iri güllərin arasını doldurur və buketə həcm verir." },
  { id: 8, name: "Gerbera", price: 5, image: image("gerbera"), moods: ["Parlaq", "Minimal", "Yumşaq"], palette: "Ağ və çəhrayı", story: "Açıq, dairəvi çiçəyi öndən görünən buketlərdə yaxşı seçilir." },
  { id: 9, name: "Xrizantema", price: 9, image: image("xrizantema"), moods: ["Klassik", "Dramatik", "Parlaq"], palette: "Sarı", story: "Sıx sarı ləçəklər ağ və bənövşəyi güllərlə aydın kontrast yaradır." },
  { id: 10, name: "Iris", price: 5, image: image("iris", "webp"), moods: ["Zərif", "Dramatik", "Minimal"], palette: "Bənövşəyi", story: "Dalğalı bənövşəyi ləçəklər ağ eustoma ilə birlikdə aydın seçilir." },
  { id: 11, name: "Hortensiya", price: 5, image: image("hortensiya", "jpeg"), moods: ["Pastel", "Yumşaq", "Romantik"], palette: "Mavi və çəhrayı", story: "İri, yumru çiçək salxımı dairəvi buketin əsasını təşkil edə bilər." },
  { id: 12, name: "Papatya", price: 5, image: image("papatya", "webp"), moods: ["Minimal", "Yumşaq", "Parlaq"], palette: "Ağ-sarı", story: "Ağ ləçəkləri və sarı mərkəzi ilə sadə, çöl gülləri üslubunda buketlərə uyğundur." },
  { id: 13, name: "Alstromeriya", price: 6, image: image("alstromeriya"), moods: ["Parlaq", "Zərif", "Klassik"], palette: "Narıncı", story: "Narıncı, naxışlı ləçəkləri ilə açıq rəngli buketə isti ton qatır." },
  { id: 14, name: "Orxideya", price: 10, image: image("orxideya", "jpeg"), moods: ["Dramatik", "Zərif", "Klassik"], palette: "Çəhrayı", story: "Budaq boyunca açılan çəhrayı çiçəklər sərbəst və kaskad formalara uyğundur." },
  { id: 15, name: "Gipsofila", price: 4, image: image("gipsofila"), moods: ["Yumşaq", "Minimal", "Pastel"], palette: "Açıq çəhrayı", story: "Xırda çiçəklər iri güllərin ətrafında yüngül haşiyə yaradır." },
];
