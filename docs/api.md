# API va WebSocket tuzilishi (v1)

2-bosqich shartnomasi. Kod, OpenAPI va testlar shu faylga mos bo'ladi. Fayl o'zgarsa, kod ham shu o'zgarishda yangilanadi.

## Umumiy qoidalar

- Manzil boshi `/api`, format JSON, kodlash UTF-8, maydonlar `camelCase`.
- Vaqtlar UTC, ISO-8601 (`2026-12-29T18:00:00.000Z`). Javoblarda `serverTime` bo'ladi, qurilma soat farqini shundan hisoblaydi.
- `id` lar UUID. PIN: 6 ta raqam, satr sifatida (`"482913"`), birinchi raqami 0 emas.
- O'qituvchi: `Authorization: Bearer <accessToken>`. O'quvchi: `X-Player-Token: <token>`.
- Begona yoki mavjud bo'lmagan narsa uchun bir xil javob: `404`.
- O'quvchiga `hiddenTests` va `solution` hech qachon yuborilmaydi. O'yin davomida o'qituvchining umumiy `/topic/game/{id}` kanalida ham ular yo'q.

### Xato formati

`application/problem+json` (RFC 9457):

```json
{
  "type": "about:blank",
  "title": "Ism band",
  "status": 409,
  "detail": "Bu ism band, boshqasini yozing.",
  "code": "NICKNAME_TAKEN",
  "errors": [{ "field": "nickname", "message": "Bu ism band, boshqasini yozing." }]
}
```

`detail` o'zbekcha va foydalanuvchiga ko'rsatiladi. `code` dastur uchun, o'zgarmaydi. `errors` faqat maydon xatolarida.

| code | status | Qachon |
| --- | --- | --- |
| VALIDATION | 400 | Maydon noto'g'ri |
| BAD_CREDENTIALS | 401 | Email yoki parol noto'g'ri (qaysi biri ekani aytilmaydi) |
| UNAUTHENTICATED | 401 | Token yo'q, eskirgan yoki bekor qilingan |
| ORIGIN_NOT_ALLOWED | 403 | `refresh` yoki `logout` begona manzildan yuborilgan |
| NOT_FOUND | 404 | Yo'q yoki sizniki emas |
| PIN_NOT_FOUND | 404 | Bunday ochiq xona yo'q |
| EMAIL_TAKEN | 409 | Email ro'yxatdan o'tgan |
| NICKNAME_TAKEN | 409 | Ism band |
| GAME_LOCKED | 409 | Xona qulflangan |
| GAME_FULL | 409 | 60 o'quvchi bor |
| TOO_MANY_GAMES | 409 | O'qituvchida 5 ta ochiq o'yin bor |
| TOO_MANY_QUIZZES | 409 | O'qituvchida 200 ta o'yin (quiz) bor |
| GAME_OVER | 409 | O'yin tugagan |
| WRONG_PHASE | 409 | Amal hozirgi holatga mos emas |
| QUIZ_EMPTY | 409 | O'yinda savol yo'q |
| VERSION_CONFLICT | 409 | Savol boshqa oynada o'zgartirilgan |
| RESET_TOKEN_INVALID | 400 | Tiklash havolasi eskirgan yoki ishlatilgan |
| TOO_LATE | 409 | Javob vaqti va 2 soniya imkon o'tgan |
| UNSUPPORTED | 405, 406, 415 | So'rov usuli yoki formati noto'g'ri |
| PAYLOAD_TOO_LARGE | 413 | Tana chegaradan katta: kirmagan odamda 16 KB, o'quvchida 64 KB, o'qituvchida 128 KB (`/api/quizzes/...` da 2 MB). Kirish avval tekshiriladi |
| RATE_LIMITED | 429 | Ko'p urinish, `Retry-After` sarlavhasi bilan. Javob yuborishda ham: mijoz javobni saqlab, qayta yuboradi |
| MAIL_UNAVAILABLE | 503 | Serverda xat yuborish (SMTP) sozlanmagan |
| INTERNAL | 500 | Serverda kutilmagan xato |

O'quvchi tokeni bilan o'qituvchi so'rovi (yoki aksincha) ham `401 UNAUTHENTICATED`.

## Kirish

| So'rov | Tana | Javob |
| --- | --- | --- |
| `POST /api/auth/register` | `{email, password, name}` | `201 AuthResponse` + cookie |
| `POST /api/auth/login` | `{email, password}` | `200 AuthResponse` + cookie |
| `POST /api/auth/refresh` | bo'sh, cookie bilan | `200 AuthResponse` + yangi cookie |
| `POST /api/auth/logout` | bo'sh | `204`, cookie o'chadi |
| `GET /api/auth/me` | | `200 Teacher` |
| `POST /api/auth/password/forgot` | `{email}` | `202`, email ro'yxatda bo'lmasa ham. SMTP sozlanmagan bo'lsa hamma emailga `503 MAIL_UNAVAILABLE` |
| `POST /api/auth/password/reset` | `{token, password}` | `204`, barcha eski refresh tokenlar bekor |

```json
{
  "accessToken": "eyJ...",
  "expiresAt": "2026-12-29T18:15:00Z",
  "teacher": { "id": "uuid", "email": "dilnoza@maktab.example", "name": "Dilnoza Karimova" }
}
```

- Access token 15 daqiqa. Refresh token 30 kun, bir martalik (har yangilashda almashadi), bazada faqat xeshi. Ishlatilgan token qayta kelsa, shu kirishning barcha tokenlari bekor bo'ladi.
- Istisno: token almashganidan keyin 10 soniya ichida qayta kelsa (sahifa yangi cookie yetib kelmasdan yangilangan yoki ikki oyna bir vaqtda so'ragan), zanjir bekor qilinmaydi va yangi token beriladi. Faqat hali bekor qilinmagan zanjirda.
- Cookie: `refresh_token`, `HttpOnly; Secure; SameSite=Strict; Path=/api/auth`. `refresh` va `logout` da `Origin` tekshiriladi.
- Email ko'pi bilan 254 belgi, parol 10–72 bayt, ism 1–80 belgi. Tiklash havolasi 30 daqiqa, bir martalik: `{PUBLIC_URL}/parol-tiklash#token=...` (`#` dan keyingi qism serverga va logga tushmaydi).
- Parol tiklansa, o'qituvchining ochiq WebSocket ulanishlari ham yopiladi va eski access token bilan qayta ulanib bo'lmaydi. REST so'rovlarda eski access token muddati tugaguncha (15 daqiqagacha) ishlaydi.
- `register`, `login` va `password/reset`: bitta IP uchun 1 daqiqada jami 120 ta (bitta maktabning hamma o'qituvchisi bir vaqtda kira oladi).
- Login: bitta email va IP juftligiga 15 daqiqada 10 xato, bitta emailga hamma IP dan jami 100 xato. Muvaffaqiyatli kirish juftlik hisobini tozalaydi. IPv6 da `/64` tarmoq bitta manzil hisoblanadi.
- `password/forgot` alohida hisobda: bitta IP uchun 1 daqiqada 60 ta, bitta emailga 15 daqiqada 3 ta. Chegaradan oshsa ham `202` qaytadi, faqat xat ketmaydi.

## O'yinlar (quiz) va savollar

| So'rov | Vazifa |
| --- | --- |
| `GET /api/quizzes?q=&page=0&size=20` | Ro'yxat, faqat o'ziniki |
| `POST /api/quizzes` | `{title}` → `201 Quiz` |
| `GET /api/quizzes/{id}` | Savollari bilan |
| `PATCH /api/quizzes/{id}` | `{title}` → `200 Quiz` |
| `DELETE /api/quizzes/{id}` | `204`. O'tgan o'yinlar va hisobotlar qoladi |
| `POST /api/quizzes/{id}/tasks` | `TaskInput` → `201 Task`, oxiriga qo'shiladi |
| `PUT /api/quizzes/{id}/tasks/{taskId}` | `TaskInput` + `version` → `200 Task` |
| `DELETE /api/quizzes/{id}/tasks/{taskId}` | `204`, tartib qayta raqamlanadi |
| `PUT /api/quizzes/{id}/tasks/order` | `{taskIds:[...]}`, hammasi bo'lishi shart → `204`. Savol `version` i oshmaydi |
| `GET /api/library/tasks?lesson=` | Tayyor 50 topshiriq (yechimsiz ro'yxat) |
| `POST /api/quizzes/{id}/tasks/import` | `{libraryIds:["49-1", ...]}` → `201 Task[]` |
| `POST /api/quizzes/{id}/tasks/{taskId}/check` | Saqlangan savolning yechimini hamma testda haqiqiy tekshiruvchi bilan ishga tushiradi → `200 CheckResult` |

Bitta o'qituvchida ko'pi bilan 200 ta o'yin (`409 TOO_MANY_QUIZZES`), 15 daqiqada 60 ta yangisi (`429`).

`QuizSummary`: `{id, title, taskCount, lastPlayedAt, updatedAt}`. Sahifa: `{items:[...], page, size, total}`, `size` ko'pi bilan 100. `Quiz`: `{id, title, updatedAt, tasks:[Task]}`.

Tayyor topshiriq: `{id, lesson, lessonTitle, title, statement, starterCode, sampleCheck, sampleOutput, timeLimitSeconds}`, ro'yxat massiv bo'lib keladi.

`Task` (faqat egasi bo'lgan o'qituvchiga):

```json
{
  "id": "uuid", "version": 3, "position": 0,
  "title": "Bank hisobi",
  "statement": "Account: balance = 0. ...",
  "starterCode": "class Account:\n    pass",
  "sampleCheck": "a = Account()\n...",
  "sampleOutput": "False True 60",
  "hiddenTests": [{ "check": "a = Account()\n...", "output": "True 0" }],
  "solution": "class Account:\n    ...",
  "timeLimitSeconds": 120
}
```

Chegaralar: nom 1–80, shart 1–2000, har bir kod maydoni 10 000, natija 4 000 belgi, yashirin test ko'pi bilan 20, vaqt 20–600 soniya, o'yinda ko'pi bilan 50 savol. `sampleCheck` va `sampleOutput` majburiy, `starterCode`, `solution` va `hiddenTests` bo'sh bo'lishi mumkin. Chegaradan oshsa `400 VALIDATION`.

Tayyor 50 topshiriqning har birida 2–4 ta yashirin test bor (`docs/yashirin-testlar.md`). Ular savol import qilinganda nusxalanadi, keyin quiz ichida mustaqil turadi. Baholashda testlar = namuna test + yashirin testlar.

### Yechimni tekshirish

`CheckResult` (faqat savol egasiga):

```json
{
  "status": "GRADED", "passed": 2, "total": 3, "taskVersion": 4,
  "tests": [
    { "kind": "SAMPLE", "index": 0, "passed": true, "reason": "OK", "expected": "False True 60", "actual": "False True 60" },
    { "kind": "HIDDEN", "index": 1, "passed": false, "reason": "DIFFERENT", "expected": "False 0", "actual": "True -10" }
  ]
}
```

- `reason`: `OK`, `DIFFERENT`, `ERROR` (kod oxirigacha bormadi), `TIMEOUT`, `OUTPUT` (chiqish 64 KB dan oshdi), `NOT_RUN`. `actual` ko'pi bilan 2 000 belgi, `ERROR` da oxirgi xato qatori.
- Tekshiruvchi 25 soniyada javob bermasa yoki ulanmagan bo'lsa `200 {"status": "UNAVAILABLE", ...}`, `tests` bo'sh.
- `solution` bo'sh bo'lsa `400 VALIDATION`. Bitta o'qituvchi uchun 1 daqiqada 20 marta, bir vaqtda 1 ta. Ikkalasida ham ortig'i `429 RATE_LIMITED`.
- Kutilgan natijalar javobga backendda qo'shiladi, tekshiruvchi konteyneriga ular kirmaydi. `UNAVAILABLE` da `passed` 0, `total` va `taskVersion` to'ladi.
- O'quvchi javoblarida bunday tafsilot hech qachon yig'ilmaydi va qaytarilmaydi: test tafsiloti yashirin testni oshkor qiladi.

## O'yin xonasi

| So'rov | Kim | Vazifa |
| --- | --- | --- |
| `POST /api/games` | o'qituvchi | `{quizId}` → `201 {id, pin, status}`. Ko'pi bilan 5 ta ochiq o'yin (`409 TOO_MANY_GAMES`), 15 daqiqada 30 ta yangisi (`429`) |
| `GET /api/games?state=open\|finished&quizId=&page=0&size=20` | o'qituvchi | O'z o'yinlari, yangisi birinchi. Ochiq o'yinga qaytish va hisobotlar uchun |
| `GET /api/games/pin/{pin}?code=` | hamma | Shu PIN bilan kirish mumkinmi: `204`, aks holda join bilan bir xil xato (`PIN_NOT_FOUND`, `GAME_LOCKED`, `GAME_FULL`, `GAME_OVER`) |
| `POST /api/games/join` | hamma | `{pin, nickname, code}` → `201 JoinResponse`. `code` ixtiyoriy: QR havolasidagi kirish kodi |
| `GET /api/games/{id}/state` | ikkalasi | Hozirgi holat, qayta ulanish uchun |
| `POST /api/games/{id}/start` | o'qituvchi | LOBBY → COUNTDOWN |
| `POST /api/games/{id}/stop` | o'qituvchi | QUESTION → GRADING |
| `POST /api/games/{id}/next` | o'qituvchi | REVEAL → SCOREBOARD → COUNTDOWN yoki PODIUM |
| `POST /api/games/{id}/end` | o'qituvchi | Istalgan holat → PODIUM; PODIUM yoki LOBBY → FINISHED |
| `PUT /api/games/{id}/lock` | o'qituvchi | `{locked}` |
| `DELETE /api/games/{id}/players/{playerId}` | o'qituvchi | Chiqarish, `204` |
| `POST /api/games/{id}/players/remove` | o'qituvchi | `{playerIds:[...]}` (1–60 ta) → `204`. Bir nechtasini birdan chiqarish, topilmagan id e'tiborga olinmaydi |
| `DELETE /api/games/{id}` | o'qituvchi | Hisobotni o'chirish: tugagan o'yin o'quvchi va javoblari bilan butunlay o'chadi, `204`. Tugamagan bo'lsa `409 WRONG_PHASE` |
| `POST /api/games/{id}/ready` | o'quvchi | Python yuklandi, `204` |
| `POST /api/games/{id}/submissions` | o'quvchi | `{gameTaskId, code}` yoki `{gameTaskId, skip:true}` → `202` |
| `GET /api/games/{id}/tasks/{gameTaskId}/submissions` | o'qituvchi | REVEAL va undan keyin: kodlar ro'yxati va namuna yechim |
| `GET /api/games/{id}/report` | o'qituvchi | JSON; `Accept: text/csv` bo'lsa CSV |

- Boshqaruv so'rovlari (`start`, `stop`, `next`, `end`) `{ "expectedStatus": "REVEAL", "expectedIndex": 2 }` qabul qiladi, ikkala maydon ham majburiy, LOBBY'da indeks `-1`. Javob `204` (`lock` da ham). Mos kelmasa `409 WRONG_PHASE` va hech narsa o'zgarmaydi: tugma ikki marta bosilsa savol sakrab ketmaydi.
- Taxallus 1–20 belgi, bo'sh joylar bittaga keltiriladi, katta-kichik harf farqsiz takrorlanmaydi. O'yin boshlangandan keyin ham kirish mumkin (qulflanmagan bo'lsa). PODIUM'da `GAME_OVER`, FINISHED'da PIN bo'shagani uchun `PIN_NOT_FOUND`.
- `JoinResponse`: `{gameId, playerId, nickname, token}`. Token 256 bit tasodifiy, bazada faqat SHA-256 xeshi.
- Chiqarilgan o'quvchining tokeni o'sha zahoti bekor bo'ladi, ismi shu o'yinda band qoladi, 60 o'rindan bittasi bo'shaydi. Istalgan bosqichda chiqarish mumkin, savol va baholash uni kutmaydi.
- Kod ko'pi bilan 10 000 belgi. Bir savolga bitta javob: takror yuborilsa birinchi javob qoladi va yana `202` qaytadi (vaqt o'tgan bo'lsa ham). Yopilgan savolga birinchi marta yuborilsa `TOO_LATE`, hali ochilmaganiga `WRONG_PHASE`, tugagan o'yinda `GAME_OVER`.
- Kodlar ro'yxati: `{gameTaskId, title, solution, submissions:[{playerId, nickname, status, passed, total, points, code, receivedAt}]}`, ism alifbosi bo'yicha. O'tkazilgan javobda `code` `null`. Natija chiqmagan savolda `409 WRONG_PHASE`.
- Bitta o'quvchi 10 soniyada ko'pi bilan 10 ta javob, 120 ta `GET /state` va 20 ta `ready` so'rovi yubora oladi. Oddiy mijoz bunga yetmaydi: javobni sekundiga ko'pi bilan bir marta qaytaradi.
- PIN cheklovi: bitta IP uchun 1 daqiqada 100 ta muvaffaqiyatsiz kirish so'rovi va shulardan ko'pi bilan 60 ta noto'g'ri PIN.
- **Kirish kodi** (`code`): lobbidagi QR havolasida PIN bilan birga turadi (`/?pin=482913&kod=...`), 128 bit. Kod to'g'ri bo'lsa so'rov PIN hisoblariga kirmaydi va ular to'lganda ham o'tadi: bitta odam noto'g'ri PIN lar bilan butun sinfni to'sib qo'ya olmaydi. Boshqa qoidalar (qulf, 60 o'rin, band ism) o'zgarmaydi. Noto'g'ri yoki eskirgan kod yuborilsa, so'rov PIN qo'lda yozilgandek davom etadi va sanaladi. Kodni faqat o'yin o'qituvchisi oladi (`host.joinCode`), o'yin tugasa ishlamaydi.
- `GET /api/games/pin/{pin}` ham shu ikkala hisobga kiradi. Topilgan PIN va muvaffaqiyatli `join` 100 talik hisobdan qaytariladi: butun maktab bitta IP'dan chiqadi, 5 sinf (150 o'quvchi) bir daqiqada kira olishi kerak. Noto'g'ri PIN ikkala hisobda qoladi, shuning uchun PIN ni taxmin qilish imkoni oshmaydi. Muvaffaqiyatli kirishlar soni xonadagi 60 o'rin bilan cheklangan.
- `GET /api/games` da `state` berilmasa, ochiq va tugagan o'yinlar birga keladi.

### Holatlar

`LOBBY → COUNTDOWN → QUESTION → GRADING → REVEAL → SCOREBOARD → COUNTDOWN ... → PODIUM → FINISHED`

- COUNTDOWN 3 soniya, keyin server o'zi QUESTION'ga o'tkazadi.
- QUESTION quyidagilardan biri bo'lsa tugaydi: `endsAt` + 2 soniya o'tdi, hamma yubordi, o'qituvchi `stop` bosdi (bunda ham kelayotgan javoblarga 2 soniya beriladi).
- GRADING barcha javob baholangach REVEAL'ga o'tadi. Tekshiruvchi (`docs/judge.md`) 60 soniyada javob bermasa, qolgan javoblar `UNGRADED` bo'ladi: 0 ball, lekin seriya uzilmaydi.
- `stop` bosilganda holat darhol GRADING bo'ladi, lekin yana 2 soniya (`endsAt` + 2 soniyadan oshmay) javob qabul qilinadi. 60 soniya GRADING boshlanishidan sanaladi.
- `end` savol paytida bosilsa, REVEAL bo'lmaydi: baholangan javoblar hisobga olinadi, ulgurmaganlari `UNGRADED`.
- Server savol ochiq paytda o'chib qolsa, qayta yongach savolga kamida 20 soniya qoladi: kerak bo'lsa `endsAt` oldinga suriladi. Shu orada yuborilgan javoblar mijozda kutib turadi va muddat o'tgani uchun rad etilmaydi. Ball savolning asl vaqtidan hisoblanadi: asl muddatdan keyin yetib kelgan javobga tezlik bali yo'q (`qolgan` 0).
- O'qituvchi uzilsa o'yin saqlanadi. 6 soat harakatsiz o'yin FINISHED bo'ladi, PIN bo'shaydi.

### Ball

- Hammasi o'tdi: `round(500 + 500 × qolgan/jami)`, ustiga seriya bonusi `100 × min(seriya − 1, 5)`. Seriya shu javobni ham hisoblaydi: 1-to'g'ri javobga 0, 2-ga 100, 6-dan boshlab 500.
- Qisman: `round(300 × o'tgan/jami)`, seriya uziladi.
- O'tkazish yoki javob yo'q: 0, seriya uziladi.
- `qolgan` server qabul qilgan vaqtdan hisoblanadi, 0 dan kichik bo'lmaydi.
- Tartib: ball kamayishi, teng bo'lsa ism alifbosi (katta-kichik harf farqsiz).
- `rankChange`: shu savoldan oldingi o'ringa nisbatan, musbat bo'lsa ko'tarilgan. 1-savolda doim 0.
- Savol yopilgandan keyin (GRADING paytida ham) kirgan o'quvchiga u savol "javobsiz" deb yozilmaydi va shaxsiy natija kelmaydi. Chiqarilgan o'quvchilar hech qaysi hisobga kirmaydi.

### `GET /state`

```json
{
  "gameId": "uuid", "quizTitle": "Klass metodlari", "pin": "482913",
  "status": "QUESTION", "index": 2, "total": 10, "locked": false,
  "serverTime": "2026-12-29T18:00:36Z",
  "startsAt": "2026-12-29T18:00:00Z", "endsAt": "2026-12-29T18:02:00Z",
  "task": { "id": "uuid", "title": "Bank hisobi", "statement": "...", "starterCode": "...", "sampleCheck": "...", "sampleOutput": "False True 60", "timeLimitSeconds": 120 },
  "seq": 41,
  "me": { "playerId": "uuid", "nickname": "Sevara", "score": 1930, "streak": 2, "submitted": false, "result": null },
  "host": null
}
```

O'quvchida `me`, o'qituvchida `host` to'ladi: `{players:[{id, nickname, ready, connected, score}], submitted, gradedCount, reveal, scoreboard, joinCode, joinAddress, judgeWorking}`. `task` faqat QUESTION, GRADING va REVEAL'da bor; COUNTDOWN'da `{title}` xolos.

- LOBBY'da `index` `-1`, `total` quizdagi savollar soni.
- `startsAt`: COUNTDOWN'da savol ochiladigan vaqt, QUESTION va GRADING'da savol ochilgan vaqt, boshqa holatda `null`. `endsAt` faqat QUESTION va GRADING'da.
- `me.result`: REVEAL va SCOREBOARD'da REVEAL (result) ma'lumoti, PODIUM va FINISHED'da PODIUM (result) ma'lumoti, boshqa holatda `null`.
- `host.joinCode`: QR havolasidagi kirish kodi, FINISHED'da `null`. `host.joinAddress`: o'quvchilar ochadigan sayt manzili (`PUBLIC_URL`), sozlanmagan bo'lsa `null`, u holda sahifaning o'z manzili olinadi.
- `host.judgeWorking`: kod tekshiruvchi oxirgi 10 soniyada belgi berganmi. `false` bo'lsa o'yinni boshlash mumkin, lekin javoblar `UNGRADED` bo'lib qolishi ehtimoli bor.
- `host.reveal` faqat REVEAL'da, REVEAL (host) ma'lumoti. `host.scoreboard`: SCOREBOARD'da SCOREBOARD, PODIUM va FINISHED'da PODIUM (game) ma'lumoti.

## WebSocket (STOMP)

Ulanish `/ws`. CONNECT sarlavhasi: o'qituvchi `Authorization: Bearer ...`, o'quvchi `X-Player-Token: ...`. Tokensiz ulanish rad etiladi. Mijoz server tomonga xabar yubormaydi (SEND rad etiladi), barcha amallar REST orqali. Rad etilganda server `ERROR` kadrini yuborib, ulanishni yopadi, `message` sarlavhasida xato kodi bo'ladi (`UNAUTHENTICATED`, `NOT_FOUND`, `UNSUPPORTED`).

- 10 soniyada CONNECT bilan tanilmagan ulanish yopiladi. Bitta ulanishda CONNECT bir marta: ikkinchisi `UNSUPPORTED`.
- Bir vaqtda o'quvchida 4 ta, o'qituvchida 10 ta ulanish. Yangisi ortiqcha bo'lsa, eng eskisi yopiladi.
- O'quvchi chiqarilsa, o'yin o'chirilsa yoki o'qituvchining paroli tiklansa, ulanishga shu zahoti hodisa bormay qo'yadi (chiqarilganda faqat `KICKED` boradi) va u yopiladi.

| Kanal | Kim obuna bo'ladi |
| --- | --- |
| `/topic/game/{id}` | Shu o'yin o'qituvchisi va o'quvchilari |
| `/topic/game/{id}/host` | Faqat shu o'yin o'qituvchisi |
| `/user/queue/result` | O'quvchi, faqat o'ziniki |

Umumiy qobiq: `{ "type": "QUESTION", "gameId": "uuid", "seq": 41, "serverTime": "...", "data": {...} }`. `seq` faqat umumiy `/topic/game/{id}` kanalidagi har hodisada bittaga oshadi. `host` va `result` hodisalarida oxirgi umumiy `seq` turadi, ular raqamni oshirmaydi. Mijoz oraliq raqam tushib qolganini ko'rsa, `GET /state` ni chaqiradi, o'zida boridan kichik `seq` li hodisani tashlab yuboradi.

LOBBY hodisasi o'yin boshlangandan keyin ham keladi (kirish, chiqarish, qulf, ulanish) va o'yin holatini o'zgartirmaydi.

| type | Kanal | data |
| --- | --- | --- |
| LOBBY | game | `{playerCount, locked}` |
| LOBBY | host | `{players:[{id, nickname, ready, connected}], locked}` |
| COUNTDOWN | game | `{index, total, title, startsAt}` |
| QUESTION | game | `{index, total, startsAt, endsAt, task}` (`task` yuqoridagi, yashirin qismsiz) |
| ANSWER_COUNT | host | `{submitted, players}`, sekundiga ko'pi bilan 4 marta |
| GRADING | game | `{index}` |
| GRADING | host | `{graded, submitted, delayed}`. `delayed`: GRADING 10 soniyadan oshdi |
| REVEAL | game | `{index, correct, partial, wrong, skipped, missing, ungraded}` |
| REVEAL | host | yuqoridagi va `{solution}` |
| REVEAL | result | `{status, passed, total, basePoints, streakBonus, points, streak, score, rank, rankChange, nextNickname, pointsToNext}` |
| SCOREBOARD | game | `{top:[{rank, nickname, score, rankChange}], streaks:[{nickname, streak}]}` (3 va undan ko'p). Ikkalasi ham ko'pi bilan 5 ta |
| PODIUM | game | `{top:[{rank, nickname, score}]}` (3 ta) |
| PODIUM | result | `{rank, score, players, pointsToNext}` |
| KICKED | result | `{}`, keyin ulanish uziladi |
| FINISHED | game | `{reason: "ENDED" \| "IDLE"}` |

`status` (javob): `PENDING`, `CORRECT`, `PARTIAL`, `WRONG`, `SKIPPED`, `UNGRADED`. REVEAL (result) da javob yubormagan o'quvchi uchun `MISSING` ham bo'ladi, u bazada saqlanmaydi.

## Hisobot

```json
{
  "gameId": "uuid", "quizTitle": "Klass metodlari", "startedAt": "...", "finishedAt": "...",
  "players": [{ "rank": 1, "nickname": "Madina", "score": 9310, "correct": 9, "partial": 1, "wrong": 0, "skipped": 0, "missing": 0, "ungraded": 0 }],
  "tasks": [{ "index": 0, "title": "Salomlashish", "correct": 22, "partial": 1, "wrong": 1, "skipped": 1, "missing": 0, "ungraded": 0, "averageSeconds": 48 }]
}
```

Faqat natijasi chiqqan savollar kiradi, o'yin davomida ham so'rash mumkin (`finishedAt` `null`). `averageSeconds`: javob yuborganlarning o'rtacha vaqti, o'tkazganlar hisobga kirmaydi, hech kim yubormagan bo'lsa `null`.

CSV: UTF-8 (BOM bilan), ajratgich `;`. `=`, `+`, `-`, `@` bilan boshlangan matn oldiga `'` qo'yiladi (Excel formulasi ishlab ketmasligi uchun).

`Accept: text/csv` bilan `view=players` (odatda) yoki `view=tasks` jadvali olinadi. Fayl nomi `Content-Disposition` da: `hisobot-<o'yin nomi>-<sana>.csv`, lotin harf, raqam va chiziqcha. Sana: o'yin boshlangan kun (UTC, `2026-12-29`). Nomda lotin harfi ham, raqam ham bo'lmasa o'rniga `oyin` yoziladi.

`players` ustunlari: o'rin, taxallus, ball va javoblar soni. `tasks` ustunlari: savol raqami, nomi, javoblar soni va o'rtacha vaqt (soniya, javob bo'lmasa bo'sh).

### Saqlash muddati

Tugagan o'yin 12 oydan keyin (`RETENTION_MONTHS`) o'quvchilari, kodlari va ballari bilan o'chiriladi. O'qituvchi uni hisobot sahifasidan oldinroq ham o'chira oladi (`DELETE /api/games/{id}`). O'yin savollari (quiz) qoladi.

### O'yinlar ro'yxati

`GameSummary`: `{id, quizId, quizTitle, pin, status, index, total, playerCount, createdAt, startedAt, finishedAt}`. `pin` faqat ochiq o'yinda, `quizId` quiz o'chirilgan bo'lsa `null`, `playerCount` chiqarilganlarsiz, `total` LOBBY'da quizdagi savollar soni. Hech qachon boshlanmagan (lobbida yopilgan) o'yin `finished` ro'yxatiga kirmaydi. Sahifa: `{items, page, size, total}`.

## Topshiriqdagi ro'yxatga qo'shilganlar

Topshiriqda bor talablar uchun kerak bo'lgan, lekin jadvallarda yozilmagan qismlar:

- Jadvallar: `refresh_token` (bir martalik refresh), `password_reset` (parolni tiklash).
- `game.locked`, `game.countdown_ends_at`, `game.ends_at`, `game.grading_started_at`, `game.last_activity_at`, `game.seq`, `game.task_count`, `game_task.opened_at`, `game_task.closed_at`, `game_task.revealed_at`, `player.joined_at`, `player.kicked_at`.
- So'rovlar: `logout`, `me`, `password/*`, `library/tasks`, `tasks/import`, `tasks/order`, `lock`, `ready`, kodlar ro'yxati.
- Hodisalar: `GRADING`, `FINISHED`.
