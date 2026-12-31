# Render'da bepul sinab ko'rish

Saytni server sotib olmasdan, vaqtincha internetga chiqarish. Karta kerak emas. **Bu haqiqiy dars uchun emas**, tanishish va kichik sinov uchun. Haqiqiy server: [`server.md`](server.md).

Render sahifalaridagi raqamlar 2026-12-31 da olingan, ular o'zgarishi mumkin.

## Avval bilib oling

- **16 yosh.** Render shartlarida ([render.com/terms](https://render.com/terms)) 16 yoshga to'lmaganlarning xizmatdan foydalanishi taqiqlangan. O'quvchilaringiz 16 dan kichik bo'lsa, ular bilan bu yerda dars o'tmang: o'zingiz, hamkasblar yoki kattaroq o'quvchilar bilan sinang.
- **Baza 30 kundan keyin yopiladi**, yana 14 kundan keyin hamma ma'lumot bilan o'chadi. Zaxira nusxa yo'q. Kerakli hisobotlarni CSV qilib yuklab oling.
- **Sayt uxlaydi.** 15 daqiqa hech kim kirmasa, o'chadi. Keyingi kirgan odam 2–3 daqiqa "Sayt uyg'onyapti" sahifasini ko'radi, sayt tayyor bo'lgach o'zi ochiladi.
- **Kod tekshiruvchi yo'q.** U Docker talab qiladi, bepul serverda buning iloji yo'q.

| Ishlaydi | Ishlamaydi yoki cheklangan |
| --- | --- |
| Test va to'g'ri/noto'g'ri savollari, ball, reyting, shohsupa | Kod savollari baholanmaydi: hisobotda "Tekshirilmadi", 0 ball. Boshlashda ogohlantirish chiqadi, "Baribir boshlash" ni bosing |
| Kod savolida "Sinab ko'rish" (Python telefonning o'zida ishlaydi) | Muharrirdagi yechimni tekshirish |
| Hisobot va CSV | Parolni tiklash xati: Render pochta portlarini yopgan. Parolni unutmang |
| O'qituvchi bo'lib ro'yxatdan o'tish, **hamma uchun ochiq** | Zaxira nusxa va Telegram kuzatuvi |

## Qancha o'quvchi sig'adi

Bepul server juda kichik: protsessorning 0,1 qismi va 512 MB. Shunday cheklov bilan noutbukda sinalgan: faqat test savollari, hamma "telefon" 20 soniya ichida kiradi. Render protsessori qancha tez ekani noma'lum, shuning uchun jadvalda noutbukning sekin rejimi (2 GHz). Render'ning o'zida hali sinalmagan.

| Holat | Kirish | Yo'qolgan javob |
| --- | --- | --- |
| Sayt endigina yongan, 15 o'quvchi | eng oxirgisi 24 soniyada | 0 |
| Sayt endigina yongan, 30 o'quvchi | eng oxirgisi 2 daqiqadan keyin, bir qismida "vaqt tugadi" xatosi | 84 dan 3 (hammasi birinchi savolda) |
| Oldin to'liq o'yin o'tgan, 30 o'quvchi | yarmi 7 soniyada, eng oxirgisi 40 soniyada | 0 |

Sayt yonishi 1,5–2,5 daqiqa. Xotira yetadi (ko'pi bilan 343 MB), yetishmaydigani protsessor.

**Xulosa: 15 o'quvchi bilan bemalol, 30 bilan faqat quyidagi tayyorgarlikdan keyin.** Ikki sinfni bir vaqtda o'ynatmang.

## Ishga tushirish

1. O'zgarishlar GitHub'dagi `main` da bo'lsin (`render.yaml` ham).
2. [dashboard.render.com](https://dashboard.render.com) da **New > Blueprint**.
3. `kod-oyini` reposi yonidagi **Connect**. Ro'yxatda bo'lmasa, avval GitHub'ni ulang va faqat shu repoga ruxsat bering.
4. Blueprint'ga nom bering, tarmoq (branch): `main`. Boshqa maydonlarga tegmang.
5. Ro'yxatda uchta narsa chiqadi: `kod-oyini` (web service), `kod-oyini-redis` (Key Value), `kod-oyini-baza` (Postgres). **Uchalasida ham Free yozilganini tekshiring.** Render karta yoki to'lov so'rasa, to'xtang: nimadir bepul emas yoki hisobda boshqa bepul baza bor (har turdan bittadan ortig'i mumkin emas).
6. **Deploy Blueprint**. Birinchi yig'ish 10–20 daqiqa olishi mumkin.
7. Blueprint sozlamalarida (**Settings**) **Auto Sync** ni **No** qiling: GitHub'ga keyingi push saytni kutilmaganda qayta yoqmasin.
8. `kod-oyini` xizmatining tepasidagi `https://...onrender.com` manzilini oching. Kutish sahifasidan keyin ro'yxatdan o'ting va bitta test savolli o'yinni telefoningiz bilan oxirigacha o'ynab ko'ring.

Parollarni yozish shart emas, ularni Render o'zi yaratadi va ulaydi. Baza va Redis tashqaridan yopiq.

**Yangilash:** xizmat sahifasida **Manual Deploy > Deploy latest commit**. Dars paytida qilmang: sayt bir necha daqiqa yopiladi.

## Darsdan oldin

1. **10 daqiqa oldin** saytni oching va bosh sahifa chiqquncha kuting.
2. Bitta sinov o'yini o'ynang: 5–6 ta test savoli, imkon qadar ko'p telefon yoki brauzer oynasi. Bu shart: server birinchi o'yinda juda sekin, keyin tezlashadi. Undan keyin sayt uxlab yoki qayta yonib qolsa, sinov o'yinini takrorlang.
3. Darsgacha saytni ochiq qoldiring va 15 daqiqadan ko'p to'xtab qolmang.
4. O'quvchilar QR kod bilan, 5–10 tadan bo'lib kirsin. Kirish sekin bo'lsa, bir marta bosib kutsin. "Bu taxallus band" chiqsa, birinchi bosish aslida o'tgan: boshqa taxallus yozsin, ortiqcha ismni lobbida chiqarib yuboring.
5. Savolga kamida 30 soniya bering va javobni oxirgi soniyaga qoldirmaslikni ayting.

**Bir narsa buzilsa.** Render bepul saytni istalgan payt qayta yoqishi mumkin. Shunda sayt 2–3 daqiqa yopiladi. Yozilgan javob va ballar bazada qoladi, lekin 30 telefon birdan qayta ulanishga urinsa, o'yin o'zi tiklanmay qolishi mumkin (sinovda shunday bo'lgan). O'quvchilar sahifani yopsin, sayt ochilishini kuting va yangi o'yin boshlang.

## Cheklovlarni kuzatish

Render'da **Billing** sahifasidagi **Monthly Included Usage**. Karta ulanmagan, shuning uchun chegaradan oshsa pul yechilmaydi, sayt oy oxirigacha to'xtaydi.

- **Trafik: oyiga 5 GB.** Test savollarida bitta yangi telefon 0,3 MB atrofida oladi. Kod savolida telefon Python'ni ham yuklaydi, yana 5,5 MB: 30 telefonga 170 MB. Telefon uni saqlab qoladi, keyingi safar qayta yuklamaydi.
- **Ishlash vaqti: oyiga 750 soat**, bitta saytga yetadi. **Yig'ish: 500 daqiqa.**

Saytni uxlatmaslik uchun tashqi "ping" xizmatini ulamang.

## O'chirish

1. Kerakli hisobotlarni CSV qilib yuklab oling.
2. Blueprint'ning **Auto Sync** i **No** ekanini tekshiring, aks holda Render o'chirilganini qayta yaratadi.
3. `kod-oyini`, `kod-oyini-redis` va `kod-oyini-baza` ning har birida **Settings**, eng pastda o'chirish tugmasi. Baza bilan birga hamma hisob va o'yinlar butunlay o'chadi.

30 kundan keyin yana sinash uchun: `kod-oyini-baza` ni o'chirib, Blueprint sahifasida **Manual sync** ni bosing. Bo'sh baza yaratiladi, hamma qaytadan ro'yxatdan o'tadi.

## Haqiqiy serverga o'tish

[`server.md`](server.md) bo'yicha, noldan. Kod bir xil, u yerda kod tekshiruvchi, zaxira va kuzatuv ham ishlaydi. Render'dagi hisoblar va o'yinlar ko'chmaydi: savollarni yangi saytda qayta tuzish kerak bo'ladi, shuning uchun Render'da katta savollar to'plamini yig'mang. Yangi sayt ishlagach, Render'dagini o'chiring.

## Dasturchi uchun

| Fayl | Vazifasi |
| --- | --- |
| `render.yaml` | Uchta bepul xizmat |
| `render/Dockerfile` | Caddy, sayt va backend bitta image'da |
| `render/render.caddy`, `navbat.caddy` | `frontend/Caddyfile` ga qo'shiladigani: kutish sahifasi, so'rovlar navbati |
| `render/yoq.sh`, `java.opts` | Ikkala jarayonni yoqish, Java sozlamalari |
| `render/mashq.sh` | Yig'ishda bitta o'yin o'tkazib, Java klasslari keshini yozadi |

Mijoz manzili (urinish cheklovlari uchun) `CF-Connecting-IP` dan olinadi. Render buni hujjatlashtirmagan, 2026-12-31 da `onrender.com` dagi ochiq sinov saytida tekshirilgan: mijoz yozgan `X-Forwarded-For` boshida qolib ketadi, `CF-Connecting-IP` ni esa Cloudflare o'zi yozadi va mijoz yuborganini rad etadi.
