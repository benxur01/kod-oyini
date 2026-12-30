# Kod o'yini: backend

Java 25, Spring Boot 4.2, PostgreSQL 18, Redis 8. API shartnomasi: [`../docs/api.md`](../docs/api.md).

Backend o'quvchi kodini o'zi ishga tushirmaydi. `APP_JUDGE` tanlaydi:

- `redis` (`prod` da odatdagi): kod navbat orqali alohida serverdagi tekshiruvchiga boradi, [`../docs/judge.md`](../docs/judge.md). Tekshiruvchi ishlamasa, javoblar 60 soniyadan keyin `UNGRADED` bo'ladi.
- `none`: hamma javob darhol `UNGRADED`.
- `fake` (`dev` va `test` da odatdagi, `prod` da server ishga tushmaydi): soxta tekshiruvchi kod matnini yechim bilan solishtiradi: teng bo'lsa hamma test o'tadi, kodda `# qisman` yozuvi bo'lsa yarmi (pastga yaxlitlanadi, shuning uchun yashirin testsiz savolda 0), aks holda hech biri. O'qituvchi "Yechimni tekshirish" ni bossa hamma test o'tadi, yechimda `# qisman` bo'lsa faqat birinchi yarmi.

## Ishga tushirish

Docker bilan hammasi birga:

```bash
cp .env.example .env        # loyiha ildizida, qiymatlarni almashtiring
docker compose up -d --build
curl http://localhost:8080/actuator/health
```

Kod yozayotganda (JDK 25 kerak, baza va Redis Docker'da):

```bash
docker compose up -d postgres redis
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

`dev` profili loyiha ildizidagi `.env` ni o'zi o'qiydi. API sahifasi: http://localhost:8080/swagger-ui/index.html (`prod` da o'chiq). SMTP sozlanmagan bo'lsa, `dev` da parolni tiklash havolasi logga chiqadi.

## Testlar

```bash
./mvnw test      # Docker kerak emas
./mvnw verify    # yuqoridagilar va *IT: Testcontainers bilan, Docker kerak
```

## Muhit o'zgaruvchilari

| Nomi | Majburiy | Vazifasi |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | | `prod` yoki `dev` |
| `JWT_SECRET` | ha | Kamida 32 bayt, aks holda server ishga tushmaydi |
| `POSTGRES_PASSWORD` | ha | Baza paroli |
| `POSTGRES_DB`, `POSTGRES_USER` | | Odatda `kodoyini` |
| `DB_HOST`, `DB_PORT` | | Odatda `localhost`, `5432` |
| `REDIS_PASSWORD` | ha | Redis paroli |
| `REDIS_HOST`, `REDIS_PORT` | | Odatda `localhost`, `6379` |
| `ALLOWED_ORIGINS` | ha | Frontend manzillari, vergul bilan: CORS, WebSocket va cookie so'rovlari |
| `PUBLIC_URL` | ha | Parolni tiklash havolasi boshlanadigan manzil |
| `TRUST_PROXY` | | `true`: mijoz IP si `X-Forwarded-For` ning oxirgi qiymatidan olinadi. Proksi orqasida yoqilmasa, hamma bitta IP bo'lib ko'rinadi |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `MAIL_FROM` | | Parolni tiklash xati, STARTTLS bilan |
| `APP_JUDGE` | | `redis`, `none` yoki `fake`, yuqorida |
| `PORT` | | Odatda `8080` |

## Paketlar (`uz.kodoyini`)

| Paket | Ichida |
| --- | --- |
| `auth` | Ro'yxatdan o'tish, kirish, JWT, refresh token, parolni tiklash, `SecurityConfig` |
| `quiz` | O'yinlar va savollar, tayyor 50 topshiriq, yechimni tekshirish (`SolutionCheck`) |
| `game` | Xona, PIN, holatlar, STOMP, `GET /state` |
| `submission` | Javob qabul qilish, `Scoring` (ball) |
| `judge` | Tekshiruvchi interfeysi, Redis navbati (`RedisJudge`), soxta va o'chirilgan xillari |
| `report` | Hisobot, JSON va CSV |
| `common` | Xato formati, urinish cheklovi, tokenlar, umumiy sozlamalar |

O'yin qanday ishlaydi:

- `Game`: qaysi holatdan qayerga o'tish mumkinligi, bazasiz sof kod.
- `GameEngine`: holatni o'zgartiradigan yagona joy. O'yin qatori qulflangan tranzaksiyada ishlaydi, hodisalar commit dan keyin ketadi.
- `GameClock`: muddatlar bazada, Redis'da faqat nusxasi. Redis tozalansa 5 soniya ichida bazadan tiklanadi.
- `SolutionCheck`: natijani tranzaksiyasiz va oqimni band qilmasdan kutadi. "Bir vaqtda bitta" belgisi xotirada.
- STOMP brokeri xotirada, shuning uchun hozircha faqat bitta nusxa (instance) ishlaydi.

## Tayyor topshiriqlar

`src/main/resources/library/tasks-50.json` qo'lda tahrirlanmaydi, `yechimlar-50.py` va `topshiriqlar-50.md` dan yasaladi:

```bash
python3 tools/build_library.py
```

## Tirik serverni sinash

`dev` profilida ishlab turgan serverda 1 o'qituvchi va 3 o'quvchi to'liq o'yin o'ynaydi (faqat python3 kerak). Har yangi versiyadan oldin ishga tushiring:

```bash
python3 backend/tools/sinov.py --restart "docker compose restart backend"
```

`--real-judge` berilsa, `APP_JUDGE=redis` va ishlab turgan tekshiruvchi bilan sinaydi: kutubxonadagidan boshqacha yozilgan to'g'ri yechim to'liq ball, xato yechim 0 olishi kerak.

`--restart` berilsa, server 1-savol o'rtasida qayta yoqiladi va o'yin davom etishi tekshiriladi. Bazada sinov ma'lumoti qoladi, haqiqiy bazada ishlatmang.
