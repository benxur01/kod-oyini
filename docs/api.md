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
| GAME_OVER | 409 | O'yin tugagan |
| WRONG_PHASE | 409 | Amal hozirgi holatga mos emas |
| QUIZ_EMPTY | 409 | O'yinda savol yo'q |
| VERSION_CONFLICT | 409 | Savol boshqa oynada o'zgartirilgan |
| RESET_TOKEN_INVALID | 400 | Tiklash havolasi eskirgan yoki ishlatilgan |
| TOO_LATE | 409 | Javob vaqti va 2 soniya imkon o'tgan |
| UNSUPPORTED | 405, 406, 415 | So'rov usuli yoki formati noto'g'ri |
| PAYLOAD_TOO_LARGE | 413 | Tana 128 KB dan katta (`/api/quizzes/...` da 2 MB) |
| RATE_LIMITED | 429 | Ko'p urinish, `Retry-After` sarlavhasi bilan |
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
| `POST /api/auth/password/forgot` | `{email}` | har doim `202` |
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
- Parol 10–72 bayt, ism 1–80 belgi. Tiklash havolasi 30 daqiqa, bir martalik: `{PUBLIC_URL}/parol-tiklash#token=...` (`#` dan keyingi qism serverga va logga tushmaydi).
- `register`, `login` va `password/reset`: bitta IP uchun 1 daqiqada jami 60 ta. `password/forgot` chegaradan oshsa ham `202` qaytaradi, faqat xat ketmaydi (bitta emailga 15 daqiqada 3 ta).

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
| `POST /api/games` | o'qituvchi | `{quizId}` → `201 {id, pin, status}` |
| `GET /api/games?state=open\|finished&quizId=&page=0&size=20` | o'qituvchi | O'z o'yinlari, yangisi birinchi. Ochiq o'yinga qaytish va hisobotlar uchun |
| `GET /api/games/pin/{pin}` | hamma | Shu PIN bilan kirish mumkinmi: `204`, aks holda join bilan bir xil xato (`PIN_NOT_FOUND`, `GAME_LOCKED`, `GAME_FULL`, `GAME_OVER`) |
| `POST /api/games/join` | hamma | `{pin, nickname}` → `201 JoinResponse` |
| `GET /api/games/{id}/state` | ikkalasi | Hozirgi holat, qayta ulanish uchun |
| `POST /api/games/{id}/start` | o'qituvchi | LOBBY → COUNTDOWN |
| `POST /api/games/{id}/stop` | o'qituvchi | QUESTION → GRADING |
| `POST /api/games/{id}/next` | o'qituvchi | REVEAL → SCOREBOARD → COUNTDOWN yoki PODIUM |
| `POST /api/games/{id}/end` | o'qituvchi | Istalgan holat → PODIUM; PODIUM yoki LOBBY → FINISHED |
| `PUT /api/games/{id}/lock` | o'qituvchi | `{locked}` |
| `DELETE /api/games/{id}/players/{playerId}` | o'qituvchi | Chiqarish, `204` |
| `POST /api/games/{id}/ready` | o'quvchi | Python yuklandi, `204` |
| `POST /api/games/{id}/submissions` | o'quvchi | `{gameTaskId, code}` yoki `{gameTaskId, skip:true}` → `202` |
| `GET /api/games/{id}/tasks/{gameTaskId}/submissions` | o'qituvchi | REVEAL va undan keyin: kodlar ro'yxati va namuna yechim |
| `GET /api/games/{id}/report` | o'qituvchi | JSON; `Accept: text/csv` bo'lsa CSV |

- Boshqaruv so'rovlari (`start`, `stop`, `next`, `end`) `{ "expectedStatus": "REVEAL", "expectedIndex": 2 }` qabul qiladi, ikkala maydon ham majburiy, LOBBY'da indeks `-1`. Javob `204` (`lock` da ham). Mos kelmasa `409 WRONG_PHASE` va hech narsa o'zgarmaydi: tugma ikki marta bosilsa savol sakrab ketmaydi.
- Taxallus 1–20 belgi, bo'sh joylar bittaga keltiriladi, katta-kichik harf farqsiz takrorlanmaydi. O'yin boshlangandan keyin ham kirish mumkin (qulflanmagan bo'lsa). PODIUM'da `GAME_OVER`, FINISHED'da PIN bo'shagani uchun `PIN_NOT_FOUND`.
- `JoinResponse`: `{gameId, playerId, nickname, token}`. Token 256 bit tasodifiy, bazada faqat SHA-256 xeshi.
- Chiqarilgan o'quvchining tokeni o'sha zahoti bekor bo'ladi, ismi shu o'yinda band qoladi.
- Kod ko'pi bilan 10 000 belgi. Bir savolga bitta javob: takror yuborilsa birinchi javob qoladi va yana `202` qaytadi (vaqt o'tgan bo'lsa ham). Yopilgan savolga birinchi marta yuborilsa `TOO_LATE`, hali ochilmaganiga `WRONG_PHASE`, tugagan o'yinda `GAME_OVER`.
- Kodlar ro'yxati: `{gameTaskId, title, solution, submissions:[{playerId, nickname, status, passed, total, points, code, receivedAt}]}`, ism alifbosi bo'yicha. O'tkazilgan javobda `code` `null`. Natija chiqmagan savolda `409 WRONG_PHASE`.
- PIN cheklovi: bitta IP uchun 1 daqiqada 100 ta kirish so'rovi (bitta sinf bitta IP'dan chiqadi) va 20 ta noto'g'ri PIN. Login: bitta email uchun 15 daqiqada 10 xato.
- `GET /api/games/pin/{pin}` shu ikkala hisobga kiradi. Faqat topilgan PIN 100 talik hisobdan qaytariladi: aks holda PIN ni tekshirib, keyin kiradigan 60 o'quvchilik sinf 120 so'rov bilan chegaraga urilardi. PIN ni taxmin qilish imkoni oshmaydi.
- `GET /api/games` da `state` berilmasa, ochiq va tugagan o'yinlar birga keladi.

### Holatlar

`LOBBY → COUNTDOWN → QUESTION → GRADING → REVEAL → SCOREBOARD → COUNTDOWN ... → PODIUM → FINISHED`

- COUNTDOWN 3 soniya, keyin server o'zi QUESTION'ga o'tkazadi.
- QUESTION quyidagilardan biri bo'lsa tugaydi: `endsAt` + 2 soniya o'tdi, hamma yubordi, o'qituvchi `stop` bosdi (bunda ham kelayotgan javoblarga 2 soniya beriladi).
- GRADING barcha javob baholangach REVEAL'ga o'tadi. Tekshiruvchi (`docs/judge.md`) 60 soniyada javob bermasa, qolgan javoblar `UNGRADED` bo'ladi: 0 ball, lekin seriya uzilmaydi.
- `stop` bosilganda holat darhol GRADING bo'ladi, lekin yana 2 soniya (`endsAt` + 2 soniyadan oshmay) javob qabul qilinadi. 60 soniya GRADING boshlanishidan sanaladi.
- `end` savol paytida bosilsa, REVEAL bo'lmaydi: baholangan javoblar hisobga olinadi, ulgurmaganlari `UNGRADED`.
- O'qituvchi uzilsa o'yin saqlanadi. 6 soat harakatsiz o'yin FINISHED bo'ladi, PIN bo'shaydi.

### Ball

- Hammasi o'tdi: `round(500 + 500 × qolgan/jami)`, ustiga seriya bonusi `100 × min(seriya − 1, 5)`. Seriya shu javobni ham hisoblaydi: 1-to'g'ri javobga 0, 2-ga 100, 6-dan boshlab 500.
- Qisman: `round(300 × o'tgan/jami)`, seriya uziladi.
- O'tkazish yoki javob yo'q: 0, seriya uziladi.
- `qolgan` server qabul qilgan vaqtdan hisoblanadi, 0 dan kichik bo'lmaydi.
- Tartib: ball kamayishi, teng bo'lsa ism alifbosi (katta-kichik harf farqsiz).
- `rankChange`: shu savoldan oldingi o'ringa nisbatan, musbat bo'lsa ko'tarilgan. 1-savolda doim 0.
- Savol yopilgandan keyin kirgan o'quvchiga u savol "javobsiz" deb yozilmaydi. Chiqarilgan o'quvchilar hech qaysi hisobga kirmaydi.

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

O'quvchida `me`, o'qituvchida `host` to'ladi: `{players:[{id, nickname, ready, connected, score}], submitted, gradedCount, reveal, scoreboard}`. `task` faqat QUESTION, GRADING va REVEAL'da bor; COUNTDOWN'da `{title}` xolos.

- LOBBY'da `index` `-1`, `total` quizdagi savollar soni.
- `startsAt`: COUNTDOWN'da savol ochiladigan vaqt, QUESTION va GRADING'da savol ochilgan vaqt, boshqa holatda `null`. `endsAt` faqat QUESTION va GRADING'da.
- `me.result`: REVEAL va SCOREBOARD'da REVEAL (result) ma'lumoti, PODIUM va FINISHED'da PODIUM (result) ma'lumoti, boshqa holatda `null`.
- `host.reveal` faqat REVEAL'da, REVEAL (host) ma'lumoti. `host.scoreboard`: SCOREBOARD'da SCOREBOARD, PODIUM va FINISHED'da PODIUM (game) ma'lumoti.

## WebSocket (STOMP)

Ulanish `/ws`. CONNECT sarlavhasi: o'qituvchi `Authorization: Bearer ...`, o'quvchi `X-Player-Token: ...`. Tokensiz ulanish rad etiladi. Mijoz server tomonga xabar yubormaydi (SEND rad etiladi), barcha amallar REST orqali. Rad etilganda server `ERROR` kadrini yuborib, ulanishni yopadi, `message` sarlavhasida xato kodi bo'ladi (`UNAUTHENTICATED`, `NOT_FOUND`, `UNSUPPORTED`).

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

### O'yinlar ro'yxati

`GameSummary`: `{id, quizId, quizTitle, pin, status, index, total, playerCount, createdAt, startedAt, finishedAt}`. `pin` faqat ochiq o'yinda, `quizId` quiz o'chirilgan bo'lsa `null`, `playerCount` chiqarilganlarsiz, `total` LOBBY'da quizdagi savollar soni. Hech qachon boshlanmagan (lobbida yopilgan) o'yin `finished` ro'yxatiga kirmaydi. Sahifa: `{items, page, size, total}`.

## Topshiriqdagi ro'yxatga qo'shilganlar

Topshiriqda bor talablar uchun kerak bo'lgan, lekin jadvallarda yozilmagan qismlar:

- Jadvallar: `refresh_token` (bir martalik refresh), `password_reset` (parolni tiklash).
- `game.locked`, `game.countdown_ends_at`, `game.ends_at`, `game.grading_started_at`, `game.last_activity_at`, `game.seq`, `game.task_count`, `game_task.opened_at`, `game_task.revealed_at`, `player.joined_at`, `player.kicked_at`.
- So'rovlar: `logout`, `me`, `password/*`, `library/tasks`, `tasks/import`, `tasks/order`, `lock`, `ready`, kodlar ro'yxati.
- Hodisalar: `GRADING`, `FINISHED`.
