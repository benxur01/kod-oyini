# Kod o'yini: dizayn maketi ("Stiker" uslubi)

Hamma ekran va holatlar oddiy HTML, CSS va JS da. Server va o'yin mantig'i yo'q, ma'lumotlar namuna.

## Ochish
- `index.html` ni brauzerda oching, yoki shu papkada `python3 -m http.server` ni ishga tushirib, `http://localhost:8000` ga kiring.
- Galereya: chapda ekranlar, tepada holatlar va kenglik (360, 768, 1280, 1920). Chap va o'ng strelka oldingi va keyingi holatga o'tkazadi. Tanlov havolada saqlanadi.
- Bitta ekran haqiqiy o'lchamda: `ekran.html?s=kod&h=xato`.
- Asosiy tugmalar bosilsa, keyingi ekranga o'tadi.
- Shriftlar uchun internet kerak. Internet bo'lmasa, tizim shrifti chiqadi.

## Fayllar
| Fayl | Vazifasi |
|---|---|
| `css/tokens.css` | rang, shrift, oraliq, kontur va soya o'lchamlari |
| `css/components.css` | komponentlar |
| `css/screens.css` | ekranlar joylashuvi |
| `css/galereya.css`, `js/galereya.js` | faqat galereya, ilovaga ko'chirilmaydi |
| `js/malumot.js` | namuna ma'lumotlar |
| `js/ikonlar.js` | SVG ikonlar |
| `js/komponentlar.js` | komponent funksiyalari |
| `js/oqituvchi.js`, `js/oquvchi.js`, `js/komponent-sahifa.js` | ekranlar |
| `js/ekranlar.js` | ro'yxat: `window.EKRANLAR` |
| `js/ekran.js` | bitta ekranni chizish, modal, fokus, mayda harakatlar |

`<html data-yuza>` o'lchamni tanlaydi (`proyektor`, `ish`, `telefon`), `<body data-fon>` fonni. Proyektorda 1rem = 16px faqat 1920x1080 da, kichikroq oynada hammasi teng kichrayadi.

## Ekranlar va holatlar
| Kimga | Ekran | id | Kenglik | Holatlar |
|---|---|---|---|---|
| O'qituvchi | Kirish | `kirish` | 1280 | `asosiy`, `bosh`, `yuklanmoqda`, `xato`, `royxat`, `tiklash`, `yangi-parol`, `uzildi` |
| O'qituvchi | Kutubxona | `kutubxona` | 1280 | `asosiy`, `yuklanmoqda`, `bosh`, `topilmadi`, `xato`, `uzildi` |
| O'qituvchi | Muharrir | `muharrir` | 1280 | `asosiy`, `yuklanmoqda`, `bosh`, `tekshirilmoqda`, `xato`, `uzildi` |
| O'qituvchi | Lobbi | `lobbi` | 1920 | `asosiy`, `kop`, `yuklanmoqda`, `bosh`, `qulflangan`, `chiqarish`, `xato`, `uzildi` |
| O'qituvchi | Tayyorlanish | `tayyorlanish` | 1920 | `3`, `2`, `1`, `uzildi` |
| O'qituvchi | Savol | `savol` | 1920 | `asosiy`, `yuklanmoqda`, `bosh`, `oxirgi-10`, `tekshirilmoqda`, `xato`, `uzildi` |
| O'qituvchi | Natija | `natija` | 1920 | `asosiy`, `kodlar`, `yuklanmoqda`, `bosh`, `xato`, `uzildi` |
| O'qituvchi | Reyting | `reyting` | 1920 | `asosiy`, `yuklanmoqda`, `bosh`, `xato`, `uzildi` |
| O'qituvchi | Shohsupa | `shohsupa` | 1920 | `qadam-1`, `qadam-2`, `qadam-3`, `yuklanmoqda`, `bosh`, `xato`, `uzildi` |
| O'qituvchi | Hisobot | `hisobot` | 1280 | `oquvchilar`, `savollar`, `yuklanmoqda`, `bosh`, `xato`, `uzildi` |
| O'quvchi | PIN | `pin` | 360 | `bosh`, `yozildi`, `yuklanmoqda`, `xato`, `kop-urinish`, `uzildi` |
| O'quvchi | Taxallus | `ism` | 360 | `bosh`, `yozildi`, `yuklanmoqda`, `band`, `qulflangan`, `uzildi` |
| O'quvchi | Kutish | `kutish` | 360 | `asosiy`, `yuklanmoqda`, `xato`, `chiqarildi`, `yopildi`, `uzildi` |
| O'quvchi | Tayyorlanish | `tayyorlanish-o` | 360 | `3`, `2`, `1`, `uzildi` |
| O'quvchi | Kod yozish | `kod` | 360 | `bosh`, `yozilmoqda`, `xato`, `tayyor`, `klaviatura`, `sinov-xato`, `sinov-togri`, `yuborilmoqda`, `otkazish`, `oxirgi-10`, `yuklanmoqda`, `uzildi` |
| O'quvchi | Tekshirilmoqda | `tekshirilmoqda-o` | 360 | `yuborildi`, `tekshirilmoqda`, `vaqt-tugadi`, `kechikdi`, `uzildi` |
| O'quvchi | Savol natijasi | `natija-o` | 360 | `togri`, `qisman`, `xato`, `otkazildi`, `javob-yoq`, `yuklanmoqda`, `ochilmadi`, `uzildi` |
| O'quvchi | Yakun | `yakun` | 360 | `shohsupada`, `orta`, `yuklanmoqda`, `bosh`, `xato`, `uzildi` |
| Komponentlar | Komponentlar | `komponentlar` | 1280 | `asosiy`, `oyin`, `xabar` |

Jami 19 ta ekran, 119 ta holat.

`klaviatura` holatidagi klaviatura maket xolos: 1024px dan keng oynada chizilmaydi. Haqiqiy ilovada uni telefon ko'rsatadi, faqat belgilar qatori bizniki.
