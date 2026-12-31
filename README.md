# Kod o'yini

Jonli dars o'yini: o'qituvchi proyektorda PIN bilan xona ochadi, o'quvchilar telefondan kirib Python kodi yozadi. Kodni server alohida yopiq konteynerda, yashirin testlar bilan tekshiradi.

Holat: ishlab chiqilmoqda, hali haqiqiy darsda sinalmagan.

| Papka | Nima |
| --- | --- |
| `backend/` | Java 25, Spring Boot: kirish, savollar, o'yin, ball, hisobot |
| `frontend/` | React, TypeScript: o'qituvchi va o'quvchi ekranlari |
| `judge/` | O'quvchi kodini konteynerda ishlatadigan xizmat |
| `dizayn/` | Tasdiqlangan dizayn (HTML) |
| `server/` | Haqiqiy server uchun: zaxira nusxa, kuzatuv va ularning sinovlari |
| `render/`, `render.yaml` | Render'ning bepul serverida vaqtincha sinash |
| `docs/` | API tuzilishi, judge, serverga qo'yish |

## Lokal ishga tushirish

Kerak: Docker, Node.js 22.12 yoki yangiroq.

1. `.env.example` dan `.env` yarating va qiymatlarni to'ldiring.
2. `docker compose up -d --build`
3. `cd frontend && npm install && npm run dev`, keyin http://localhost:5173

Telefonlardan kirish uchun `.env` dagi `PUBLIC_URL` saytning haqiqiy manzili bo'lsin: lobbidagi QR kod shundan yasaladi.

Haqiqiy tekshiruvchini ulash: `judge/README.md`. Testlar: `backend/README.md`, `frontend/README.md`.

## Haqiqiy serverga qo'yish

HTTPS, har kunlik zaxira nusxa, Telegram'ga xabar beradigan kuzatuv, yangilash va orqaga qaytarish: [`docs/server.md`](docs/server.md). Hammasini o'z kompyuteringizda sinash: `python3 server/sinov/test_server.py`.

Serversiz, bepul va vaqtincha (kod tekshiruvchisiz) sinab ko'rish: [`docs/render.md`](docs/render.md).

**Diqqat:** tayyor 50 topshiriqning yechimlari va yashirin testlari ham shu repoda ochiq turibdi. Baho uchun o'zingiz tuzgan savollardan foydalaning.

---

## Eski prototip (Google Apps Script, 9-versiya)

O'qituvchi PIN bilan jonli o'yin ochadi, o'quvchilar Python kodi yozadi.

### Fayllar
- `Code.gs`: server (Google Apps Script): xona, ball, reyting va 50 ta topshiriq.
- `Index.html`: o'qituvchi va o'quvchi ekranlari, muharrir, jonli xato ko'rsatish.
- `topshiriqlar-50.md`: 49–59-darslar topshiriqlari.
- `yechimlar-50.py`: namuna yechimlar (faqat o'qituvchi uchun).

### O'rnatish
1. https://script.google.com da yangi loyiha oching.
2. `Code.gs` ichidagini `Code.gs` fayliga qo'ying.
3. "+" > HTML, nomi `Index`. `Index.html` ichidagini qo'ying.
4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
5. Berilgan `/exec` havolani `Index.html` dagi `var APP = '...'` qatoriga yozing
   (QR kod va o'quvchi havolasi shundan olinadi), saqlang.
6. Deploy > Manage deployments > Edit > New version.

Brauzerga internet kerak: Pyodide, CodeMirror va QR kutubxonasi CDN'dan yuklanadi.

### Topshiriq qo'shish
`Code.gs` dagi `TASKS` ro'yxatiga qator qo'shing:
`[dars, nom, shart, boshlang'ich_kod, tekshiruv_kodi, kutilgan_natija]`

### Ma'lum kamchiliklar
- Javob to'g'riligini o'quvchining brauzeri hisoblaydi, uni aldash mumkin.
- Apps Script bir vaqtda 30 ta bajarilish bilan cheklangan.
- O'qituvchi logini yo'q: havolani bilgan har kim o'yin ocha oladi.
- Natijalar doimiy saqlanmaydi (kesh 6 soatgacha).
