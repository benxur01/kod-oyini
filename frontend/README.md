# Kod o'yini: frontend

React 19, TypeScript, Vite. O'quvchi (telefon) va o'qituvchi (kompyuter, proyektor) ekranlari. Shartnoma: [`../docs/api.md`](../docs/api.md), dizayn: [`../dizayn/`](../dizayn/README.md).

## Ishga tushirish

Node 22.12 yoki yangiroq kerak. Backend `http://127.0.0.1:8080` da ishlab turgan bo'lsin (`../backend/README.md`).

```bash
npm ci
npm run dev        # http://localhost:5173
```

- O'quvchi: `/`, QR havolasi `/?pin=482913&kod=...` (kod: `../docs/api.md`, "Kirish kodi"). O'qituvchi: `/oqituvchi`, muharrir `/oqituvchi/muharrir/<id>` (hali saqlanmagan yangi o'yin: `/muharrir/yangi`), o'yin sahifasi `/oqituvchi/oyinlar/<id>`, hisobotlar `/oqituvchi/hisobotlar`, "Yangi o'yin" oynasi `/oqituvchi/yangi`. Kirmasdan ochiladi: `/kashf-etish` (tayyor savollar nomlari), `/organish` (hali "Tez orada").
- Backend boshqa joyda bo'lsa: `BACKEND_URL=http://127.0.0.1:18080 npm run dev`.
- `/api` va `/ws` Vite orqali backendga uzatiladi. Sahifa manzili backenddagi `ALLOWED_ORIGINS` da bo'lishi shart.
- Telefondan sinash: `npm run dev -- --host`, keyin `ALLOWED_ORIGINS` ga `http://<kompyuter IP si>:5173` ni ham qo'shing va `PUBLIC_URL` ni shu manzilga o'zgartiring: lobbidagi QR kod shundan olinadi. O'qituvchi `localhost` dan kiradi: kirish cookie si (`Secure`) oddiy http manzilda saqlanmaydi.
- Javoblarni kim baholashini backenddagi `APP_JUDGE` tanlaydi. `prod` da haqiqiy tekshiruvchi (`../judge/README.md`) ishlab turgan bo'lsin, aks holda hamma javob "Tekshirib bo'lmadi" bo'ladi. `dev` da odatda soxtasi ishlaydi.

Bazangizga tegmaydigan vaqtinchalik backend: `npm run stack` (18080-port, Ctrl+C bilan o'chadi).

## Testlar

```bash
npm run lint       # oxlint va TypeScript
npm test           # Vitest
npm run e2e        # Playwright: to'liq o'yin haqiqiy backend bilan
npm run e2e -- --real-judge   # "qabul" testi haqiqiy tekshiruvchi bilan
```

Birinchi `e2e` dan oldin: `npx playwright install chromium`. Docker (`postgres:18-alpine`, `redis:8-alpine` obrazlari yuklangan) va JDK 25 kerak.

`e2e/run.mjs` `kodoyini-e2e` nomli alohida muhit yoqadi (portlar 15432, 16379, 18080, 14173, ma'lumot faqat xotirada), testdan keyin faqat o'shani o'chiradi. `kod-oyini` konteynerlariga va `.env` ga tegmaydi. Odatda javoblarni soxta tekshiruvchi baholaydi. `--real-judge` `../judge` dan alohida image'lar yig'ib, o'z worker'ini yoqadi va oxirida ikkalasini ham o'chiradi. Bitta test: `npm run e2e -- oyin.spec`. Ekran suratlari `e2e/natija/` da.

API o'zgarsa: `npm run stack`, boshqa oynada `npm run api` (`openapi/openapi.json` va `src/api/schema.d.ts` yangilanadi).

## Yig'ish

```bash
npm run build      # dist/
npm run preview    # http://localhost:4173, quyidagi xavfsizlik sarlavhalari bilan
```

Haqiqiy serverda saytni Caddy beradi: `Dockerfile` frontendni yig'adi, `.wasm`, `.mjs` va boshqalarni oldindan siqib qo'yadi, `Caddyfile` da yo'llar, kesh va `/api`, `/ws` ni backendga uzatish. Qo'llanma: [`../docs/server.md`](../docs/server.md). Boshqa veb-server ishlatilsa, undan ham shular kutiladi:

- fayl topilmasa `index.html` (sahifa yo'llari brauzerda), lekin yo'q `/assets/*`, `/python/*`, `/pyodide/*` da 404;
- `/api` va `/ws` shu manzildan backendga (`/ws` da `Upgrade`), HTTPS bilan;
- `.wasm` uchun `application/wasm`, `.mjs` uchun `text/javascript`, siqilgan holda (Python 13,5 MB, siqilganda 5,5 MB atrofida);
- `/assets/*`, `/python/*` va `/pyodide/*`: `Cache-Control: public, max-age=31536000, immutable` (nomida xesh yoki versiya bor), `index.html`: `no-cache`.

### Sarlavhalar

Yagona manba: `headers.js`. Undan `vite preview` (e2e shu bilan o'tadi) ham, serverdagi Caddy ham oladi (`scripts/server-fayllari.mjs`), qo'lda ko'chiriladigan joy yo'q. Hamma javobda bir xil, `.js` da ham (worker o'z faylining CSP si bilan ishlaydi). Faqat `/python/*` da (o'quvchi kodi ishlaydigan worker) `Content-Security-Policy` boshqa: unda saytning aniq manzili yoziladi, CSP bu yerda `'self'` bilan papkani cheklay olmaydi. HTTPS da `Strict-Transport-Security` ham qo'shiladi.

- Worker CSP si nima uchun: Python kodi `import js` orqali brauzer imkoniyatlariga yetadi. Bir brauzerda o'qituvchi ham kirgan bo'lsa, kod uning cookie si bilan `/api` ga so'rov yubora olmasin. Birinchi to'siq `src/python/lockdown.ts` (tarmoq va xotira o'chiriladi), bu sarlavha ikkinchisi. `npm run dev` da CSP yo'q, faqat birinchisi ishlaydi.
- `'wasm-unsafe-eval'` Python (WebAssembly) uchun. Oddiy `unsafe-eval` ham, `unsafe-inline` skript ham kerak emas.
- `style-src` dagi `'unsafe-inline'` CodeMirror uchun.
- Eski Safari (15.4 dan oldingi) `connect-src 'self'` ga WebSocket ni kiritmaydi. Kerak bo'lsa `wss://<sayt>` qo'shing.

## Tuzilishi (`src/`)

| Papka | Ichida |
| --- | --- |
| `api` | So'rovlar, xatolar, o'qituvchi sessiyasi, OpenAPI turlari |
| `game` | O'yin holati: `model.ts` (sof reducer), `client.ts` (STOMP va `GET /state`), `clock.ts` (server soati), `events.ts` (hodisa turlari) |
| `student` | PIN, kutish, kod yozish (`CodeScreen`), javob tanlash (`AnswerScreen`), natija, yakun; `answers.ts` javobni yetkazadi |
| `site` | Ochiq sahifalar va ularning menyusi (`Topbar.tsx`), kirgan o'qituvchining qobig'i (`Shell.tsx`: qidiruv, bo'limlar, hisob) |
| `teacher` | Kirish, o'yinlar ro'yxati (`LibraryPage`), o'yin sahifasi (`QuizPage`), uch nuqtali amallar (`QuizMenu`), proyektor ekranlari, xona sozlamalari (`SettingsPanel`, `rooms.ts`) |
| `teacher/quiz` | Savollar muharriri: `store.ts` (o'zi saqlash, React'siz), `fields.ts` (savol turlari, chegaralar, tur almashtirish), `drafts.ts` (brauzerdagi nusxa), `SlideList`, `ChoiceForm`, `QuestionForm`, `Properties` (uch ustun), `Preview.tsx` ("Ko'rish") |
| `teacher/reports` | Hisobotlar ro'yxati va hisobot, hisob-kitobi `report.ts` da |
| `python` | Pyodide worker, tarmoqni yopish (`lockdown.ts`), namuna testni ishga tushirish, xatolarni o'zbekcha tushuntirish |
| `editor` | CodeMirror, telefon uchun belgilar qatori |
| `ui`, `styles`, `lib` | Komponentlar, dizayndan ko'chirilgan CSS, mayda yordamchilar |

Qanday ishlaydi:

- Ekran faqat serverdagi holatdan chiziladi. Hodisa raqami (`seq`) uzilsa, ulanish tiklansa yoki sahifa qayta ochilsa `GET /state` so'raladi. WebSocket yopiq tarmoqda har 2 soniyadagi so'rov bilan ishlaydi.
- Javob avval telefonda saqlanadi, keyin yuboriladi va server qabul qilguncha qayta uriniladi. Vaqt tugaganda o'zgartirilgan kod o'zi ketadi.
- Access token faqat xotirada. Refresh token bir martalik, shuning uchun yangilash tablar orasida `navigator.locks` bilan navbatga qo'yiladi. Yangilash o'rtasida sahifa qayta yuklansa, serverdagi 10 soniyalik imkon qutqaradi.
- Muharrirda har savol alohida va qat'iy navbat bilan saqlanadi (yozish to'xtagach 1 soniyada). Serverga yetmagan tahrir `localStorage` da turadi va keyin taklif qilinadi. Savol boshqa oynada o'zgargan bo'lsa, qaysi nusxa qolishini o'qituvchi tanlaydi.
- Yangi savol to'liq bo'lguncha qoralama: faqat shu brauzerda, ro'yxatdagi o'z o'rnida. Test uchun savol matni, kamida ikki javob va to'g'ri javob belgisi, kod uchun nom, shart, namuna test va kutilgan natija kerak. To'lishi bilan o'yinga o'zi qo'shiladi va tartib yuboriladi. O'yinda faqat to'liq savollar chiqadi; "Saqlash" nima yetishmayotganini savolma-savol aytadi.
- "Bo'sh o'yin" serverda birinchi yozuvdan keyin yaratiladi (`newQuizApi`, `begin`), manzil shunda almashadi. Tegilmasdan yopilsa hech narsa qolmaydi.
- "Ko'rish" proyektor va telefonni `iframe` ichida chizadi, chunki uslublar oyna kengligi va `html` shrift o'lchamiga bog'liq. O'yindagi komponentlarning o'zi (`ChoiceBoard`, `AnswerView`), so'rov yuborilmaydi.
- O'qituvchining tanlovlari brauzerda: xona sozlamalari (`kod-oyini:xona:<o'qituvchi id>`, keyingi xonaga qo'yiladi), ro'yxat ko'rinishi va tartibi (`kod-oyini:royxat`).
- Matni telefonga yuborilmaydigan savolda (`textHidden`) telefon faqat harflarni chizadi. Proyektor to'liq savolni TASK hodisasidan oladi, u yo'qolsa holatni qayta so'raydi.
- Yangi o'yin va nusxa so'rovida mijoz kaliti bor: javobi yo'qolib qaytarilsa, ikkinchi o'yin paydo bo'lmaydi.
- Test savolida bitta bosish javobni yuboradi. Javob kod javobidek avval saqlanadi (`AnswerBox.choose`), ikkinchi bosish e'tiborga olinmaydi.
- Kod savoli yo'q o'yinda (`hasCode: false`) telefon Python va muharrirni yuklamaydi.
- Yashil "Namuna testdan o'tdi" yakuniy baho emas, bahoni faqat server beradi.
- Muharrir, Python va o'qituvchi qismi alohida bo'laklar: PIN sahifasi ularni yuklamaydi. Undagi menyu ham o'zicha so'rov yubormaydi: kirilgan-kirilmaganini brauzerdagi belgidan taxmin qiladi. Hamma fayl o'z serverimizdan, CDN yo'q.
