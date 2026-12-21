# Florè üçün müdafiə ssenarisi

## Nəyi nümayiş etdiririk?

Müştəri büdcəsinə uyğun gülləri seçir, buket üçün göstəriş verir və sifarişin yekun məbləğini görür. Floristə sifarişlə birlikdə konkret gül siyahısı, miqdarlar, qablaşdırma və təbrik mətni çatır.

## Hazırlıq

[İşə salma təlimatına](README.md) uyğun olaraq ayrıca demo bazası ilə başlayın. Yalnız sınaq məlumatlarından istifadə edin. İdarəçi və müştəri üçün ayrı brauzer profilləri açın. Serverin işlədiyini və kataloqun yükləndiyini yoxlayın. Təqdimatda məxfi açarları və real müştəri məlumatlarını göstərməyin.

## 5–7 dəqiqəlik nümayiş

1. **Mağaza və axtarış.** Kataloqda “çəhrayı” yazın, “Pastel” filtrini seçin, qiymətə görə sıralayın. Filtrləri təmizləyin. Pionu sevimlilərə əlavə edin. Dil və mövzu seçimlərini göstərin.
2. **Hesab və seçim.** Yeni müştəri kimi qeydiyyatdan keçin. 5 qızılgül, 3 pion və 4 gipsofila seçin. Səhifəni yeniləyin, səbətdə 12 gülün qaldığını göstərin.
3. **Buket planı.** Səbətdən “Buket planı hazırla” düyməsinə keçin. “Minimal”, “Dairəvi” və “Lentli” seçin. Planı yaradıb yadda saxlayın. “Pionları mərkəzə yerləşdir” yazın. Əsas gülün dəyişdiyini, gül saylarının isə saxlandığını göstərin.
4. **Hesablama.** “Sifarişə keç” düyməsini seçin. Mərkəzi Bakı, “Gecə səması” kartı və təbrik mətnini daxil edin. İlkin SILVER pilləsində aşağıdakı hesab alınmalıdır.

| Maddə | Məbləğ |
| --- | ---: |
| 5 qızılgül × 4 AZN | 20 AZN |
| 3 pion × 6 AZN | 18 AZN |
| 4 gipsofila × 4 AZN | 16 AZN |
| Güllərin cəmi | 54 AZN |
| 2% endirim | −1,08 AZN |
| Çatdırılma | 10 AZN |
| **Yekun** | **62,92 AZN** |

5. **İki rolun əlaqəsi.** Sınaq sifarişini göndərin. Müştərinin tarixçəsində “Hazırlanma və çatdırılma” bölməsini açın. İdarəçi kimi eyni nömrəli sifarişin məzmununu müqayisə edin, “Qəbul edildi” mərhələsinə keçirin. Müştəri panelində “Yenilə” düyməsi ilə dəyişikliyi göstərin.
6. **Əlavə dəyər.** Vaxt qalarsa, 40 AZN büdcə ilə gül təklifi alın. Təqvimdə gələcək tarix yaradın və xatırlatma faylını endirin. Əlaqə formasından yazılan müraciətin idarəçi panelinə düşdüyünü göstərin.

## Mümkün suallar

**Müştəri qiyməti dəyişsə nə baş verir?** Server məhsulun qiymətini ID-yə görə özü tapır, qəpiklə hesablayır, sifarişdən əvvəl gözlənilən yekunu müqayisə edir. Uyğunsuzluq zamanı sifarişi qəbul etmir.

**Təklif və buket planı necə işləyir?** Büdcə köməkçisi mövcud kataloqda üsluba və məbləğə uyğun kombinasiya seçir. Studiyada qaydalar əsasında strukturlaşdırılmış plan hazırlanır. Hər sərbəst cümlənin avtomatik başa düşüləcəyinə zəmanət verilmir. Florist son qeydi də görür.

**Endirimi niyə dərhal artırmırıq?** Yalnız çatdırılmış və tamamlanmış alışlar pilləni yüksəldir. Geri qaytarma zamanı pillə yenidən hesablanır.

**Yayım üçün nə qalır?** Real domen, server sirləri, rəsmi əlaqə vasitələri, ehtiyat nüsxələr və əməliyyat qaydaları hazırlanmalıdır. Google girişi və e-poçtla şifrə bərpası ayrıca konfiqurasiya tələb edir. Onlayn ödəniş, canlı kuryer izləməsi və avtomatik göndəriş nümayişə daxil deyil.
