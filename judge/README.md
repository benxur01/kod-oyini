# Kod tekshiruvchi

Navbatdan o'quvchi kodini oladi, har javobni yangi yopiq konteynerda ishlatadi, natijani qaytaradi. Qanday ishlashi, himoya va uning chegaralari: [`../docs/judge.md`](../docs/judge.md).

**Diqqat:** worker Docker soketiga ulanadi, bu shu serverda root huquqiga teng. Haqiqiy darslar uchun uni asosiy sayt, baza va boshqa muhim narsalardan alohida serverga qo'ying.

## Alohida serverda

Haqiqiy sayt uchun to'liq qo'llanma (VPN, firewall, kuzatuv bilan): [`../docs/server.md`](../docs/server.md). Bu yerda faqat tekshiruvchining o'zi.

Kerak: Linux (cgroup v2), Docker 25 yoki yangiroq, asosiy server bilan ichki tarmoq yoki VPN (masalan, WireGuard). Redis'ni internetga ochmang.

Asosiy serverda `.env`:

```bash
JUDGE_REDIS_PASSWORD=...   # openssl rand -hex 24
REDIS_BIND=10.0.0.1        # asosiy serverning ichki tarmoq yoki VPN manzili
```

`docker compose up -d` Redis va backendni yangi sozlama bilan qayta yoqadi. `prod` profilida haqiqiy tekshiruvchi o'zi tanlanadi.

Tekshiruvchi serverga `judge/` papkasi va `docker-compose.judge.yml` ni ko'chiring, yonida `.env`:

```bash
JUDGE_REDIS_HOST=10.0.0.1
JUDGE_REDIS_PASSWORD=...   # asosiy serverdagi bilan bir xil
DOCKER_GID=...             # stat -c %g /var/run/docker.sock
```

```bash
docker compose -f docker-compose.judge.yml up -d --build
docker compose -f docker-compose.judge.yml logs -f worker     # "Tayyor: bir vaqtda N ta javob"
```

Ikkinchi tekshiruvchi server qo'shish uchun shuni takrorlang, faqat `JUDGE_NAME` boshqa bo'lsin.

## Bitta kompyuterda

Faqat o'zingiz sinash uchun. Loyiha ildizidagi `.env` ga qo'shing:

```bash
APP_JUDGE=redis
JUDGE_REDIS_PASSWORD=...               # openssl rand -hex 24
JUDGE_REDIS_HOST=redis
JUDGE_NETWORK=kod-oyini_default        # asosiy loyihaning tarmog'i
JUDGE_NETWORK_EXTERNAL=true
DOCKER_GID=...                         # stat -c %g /var/run/docker.sock
JUDGE_CONCURRENCY=6                    # kompyuter boshqa ishlarga ham yetsin
```

```bash
docker compose up -d --build                                  # Redis va backend qayta yonadi
docker compose -f docker-compose.judge.yml up -d --build
python3 backend/tools/sinov.py --real-judge                   # to'liq o'yin, bazada sinov ma'lumoti qoladi
```

Soxta tekshiruvchiga qaytish (`dev`): `APP_JUDGE` qatorini o'chiring va `docker compose up -d`.

## Yangilash

`runner.py` va worker birga o'zgaradi, shuning uchun ikkala image ham bitta buyruq bilan yig'iladi:

```bash
docker compose -f docker-compose.judge.yml up -d --build
```

Avval tekshiruvchini, keyin backendni yangilang. Teskarisi ham o'yinlarni buzmaydi, faqat worker yangilanmaguncha "Yechimni tekshirish" javob bermaydi.

## Muhit o'zgaruvchilari

| Nomi | Odatda | Vazifasi |
| --- | --- | --- |
| `JUDGE_REDIS_PASSWORD` | majburiy | Redis'dagi `judge` foydalanuvchisining paroli |
| `JUDGE_REDIS_HOST`, `JUDGE_REDIS_PORT` | majburiy, `6379` | Redis manzili |
| `JUDGE_REDIS_TLS` | `false` | `true`: TLS (rediss). Redis tomonda ham TLS sozlangan bo'lishi kerak. O'z sertifikat markazingiz bo'lsa, `JUDGE_REDIS_CA` ga fayl yo'li (faylni worker konteyneriga o'zingiz ulaysiz) |
| `DOCKER_GID` | majburiy | Docker soketi guruhi |
| `JUDGE_NAME` | `judge-1` | Worker nomi, har serverda boshqa bo'lsin |
| `JUDGE_CONCURRENCY` | `(yadrolar − 1) × 2` | Bir vaqtda nechta javob. Bo'sh turgan konteynerlar shuning ikki barobarigacha, har biri 8 MB atrofida |
| `JUDGE_CPUSET` | hammasi | Sinov konteynerlari uchun yadrolar, masalan `0-7` |
| `JUDGE_RUNTIME` | runc | Boshqa runtime, masalan gVisor uchun `runsc` (oldin serverga o'rnatiladi) |
| `JUDGE_LOG_LEVEL` | `INFO` | |

Vaqt, xotira va boshqa cheklovlar topshiriqda belgilangan, shuning uchun muhitdan o'zgarmaydi (`worker/config.py`, `Limits`).

## Testlar

Docker va Python 3.14 kerak. Testlar o'z Redis'ini, worker'ini va `kod-oyini-sandbox-test` image'ini ishlatadi, ishlab turgan loyihaga (`kod-oyini-sandbox:latest`) tegmaydi, oxirida hammasini o'chiradi.

```bash
python3 -m venv /tmp/judge-venv && /tmp/judge-venv/bin/pip install -r judge/requirements.txt
/tmp/judge-venv/bin/python judge/tests/test_grading.py      # taqqoslash, Docker'siz
/tmp/judge-venv/bin/python judge/tests/test_sandbox.py      # 50 topshiriq va hujumlar, 5 daqiqagacha
/tmp/judge-venv/bin/python judge/tests/test_queue.py        # worker o'lishi, Redis uzilishi, yechimlar navbati
/tmp/judge-venv/bin/python judge/tests/yuklama.py --cpuset 0-7   # 150 javob birdaniga
```
