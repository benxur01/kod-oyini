# Haqiqiy serverga qo'yish

Ikki server kerak: **sayt** (sayt, baza, zaxira) va **tekshiruvchi** (o'quvchi kodi ishlaydigan alohida server, nega alohida: [`judge.md`](judge.md)). Bo'limlarni tartib bilan bajaring.

Misollarda: domen `oyin.example.uz`, ichki manzillar `10.0.0.1` (sayt) va `10.0.0.2` (tekshiruvchi). O'zingiznikiga almashtiring.

## 1. Nima kerak

| Nima | Qanday |
| --- | --- |
| Sayt serveri | 2 vCPU, 4 GB RAM, 40 GB SSD, Ubuntu 24.04, ochiq IPv4 manzil |
| Tekshiruvchi serveri | 5 xona bir vaqtda o'ynasa 8 vCPU, 8 GB RAM. Bitta sinfga 4 vCPU, 4 GB yetishi kerak, lekin bu o'lchanmagan: birinchi darsdan oldin `yuklama/` bilan sinab ko'ring. Shu data-markazda bo'lgani yaxshi |
| Domen | `oyin.example.uz` kabi |
| Tashqi zaxira joyi | S3 ga mos xotira (bucket) yoki SFTP server. **Boshqa kompaniyada** bo'lgani yaxshi: hisob bloklansa, ikkalasi birga yo'qolmasin |
| Telegram bot | 7-bo'lim |

**DNS:** domenga bitta `A` yozuvi, qiymati sayt serverining IPv4 manzili. `AAAA` (IPv6) yozuvini qo'shmang: sayt faqat IPv4 da ochiladi. Yozuv ko'ringuncha kuting (`dig +short oyin.example.uz`), sertifikat busiz olinmaydi.

## 2. Ikkala serverni tayyorlash

**SSH faqat kalit bilan.** Kompyuteringizda `ssh-keygen -t ed25519`, keyin `ssh-copy-id foydalanuvchi@server`. Kalit bilan kirish ishlaganini tekshirgach, serverda:

```bash
echo 'PasswordAuthentication no' | sudo tee /etc/ssh/sshd_config.d/10-kalit.conf
sudo systemctl reload ssh
```

Eski oynani yopmay turib, yangi oynadan kirib ko'ring.

**Yangilanishlar, qo'shimcha xotira (swap) va Docker:**

```bash
sudo apt update && sudo apt upgrade -y && sudo apt install -y unattended-upgrades git wireguard ufw
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
curl -fsSL https://get.docker.com -o get-docker.sh && sudo sh get-docker.sh
sudo usermod -aG docker $USER      # keyin chiqib, qayta kiring
docker compose version             # 2.24.4 yoki yangiroq bo'lsin
```

**Firewall.** Avval SSH ga ruxsat, keyin yoqish:

```bash
sudo ufw allow 22/tcp
sudo ufw allow 51820/udp           # WireGuard
sudo ufw allow 80,443/tcp          # faqat sayt serverida
sudo ufw enable
```

Hosting panelidagi firewall'da ham faqat shu portlarni oching. **Muhim:** Docker ochgan port `ufw` dan chetlab o'tadi, ya'ni `ufw` uni yopmaydi. Shuning uchun compose fayllarida portlarning o'zi cheklangan: tashqariga faqat 80 va 443, Redis esa faqat VPN manzilida. `REDIS_BIND` ga hech qachon `0.0.0.0` yoki ochiq IP yozmang.

## 3. Serverlar orasidagi yopiq tarmoq (WireGuard)

Har ikkala serverda kalit yarating:

```bash
wg genkey | sudo tee /etc/wireguard/maxfiy | wg pubkey     # ekranga ochiq kalit chiqadi
sudo chmod 600 /etc/wireguard/maxfiy
```

`/etc/wireguard/wg0.conf`, sayt serverida (tekshiruvchida manzillar va kalitlar teskari):

```ini
[Interface]
Address = 10.0.0.1/24
ListenPort = 51820
PrivateKey = <shu serverdagi /etc/wireguard/maxfiy ichidagi qator>

[Peer]
PublicKey = <tekshiruvchi serverning ochiq kaliti>
Endpoint = <tekshiruvchi serverning ochiq IP si>:51820
AllowedIPs = 10.0.0.2/32
PersistentKeepalive = 25
```

```bash
sudo chmod 600 /etc/wireguard/wg0.conf
sudo systemctl enable --now wg-quick@wg0
ping -c 3 10.0.0.2                 # sayt serveridan
```

Sayt serverida Docker VPN dan keyin yonsin, aks holda server qayta yonganda Redis `10.0.0.1` ni topolmay, ishga tushmaydi:

```bash
sudo mkdir -p /etc/systemd/system/docker.service.d
printf '[Unit]\nAfter=wg-quick@wg0.service\nWants=wg-quick@wg0.service\n' | sudo tee /etc/systemd/system/docker.service.d/vpn.conf
sudo systemctl daemon-reload
```

## 4. Sayt serveri

```bash
git clone https://github.com/benxur01/kod-oyini.git && cd kod-oyini
cp .env.example .env && chmod 600 .env
openssl rand -hex 24               # har parol uchun alohida
```

`.env` da to'ldiring (qolganini o'zgartirmang):

| Nomi | Qiymat |
| --- | --- |
| `COMPOSE_FILE` | `docker-compose.yml:docker-compose.prod.yml`. Shundan keyin oddiy `docker compose ...` haqiqiy server sozlamasini ishlatadi |
| `DOMAIN` | `oyin.example.uz`, `https://` siz |
| `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JUDGE_REDIS_PASSWORD`, `JWT_SECRET` | `openssl rand -hex 24` (`JWT_SECRET` uchun 32) |
| `REDIS_BIND` | `10.0.0.1` |
| `BACKUP_PASSWORD` | `openssl rand -hex 24` |
| `BACKUP_REMOTE` va kalitlari | 6-bo'lim |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | 7-bo'lim |
| `SMTP_*`, `MAIL_FROM` | Parolni tiklash xati uchun, bo'sh qolishi mumkin |

`ALLOWED_ORIGINS`, `PUBLIC_URL` va `TRUST_PROXY` ga tegmang: haqiqiy serverda ular `DOMAIN` dan o'zi olinadi.

**`BACKUP_PASSWORD` va `JWT_SECRET` ni hozirning o'zida serverdan tashqariga ham yozib qo'ying** (parol menejeri, qog'oz). `BACKUP_PASSWORD` yo'qolsa, zaxirani hech kim ocholmaydi, biz ham.

```bash
docker compose up -d --build       # birinchi marta 5-10 daqiqa
docker compose ps                  # hammasi "Up", backend va postgres "healthy"
```

## 5. Tekshiruvchi serveri

```bash
git clone https://github.com/benxur01/kod-oyini.git && cd kod-oyini
stat -c %g /var/run/docker.sock    # DOCKER_GID
nano .env && chmod 600 .env
```

```bash
COMPOSE_FILE=docker-compose.judge.yml:docker-compose.judge.prod.yml
JUDGE_REDIS_HOST=10.0.0.1
JUDGE_REDIS_PASSWORD=...           # sayt serveridagi bilan bir xil
DOCKER_GID=...
DOMAIN=oyin.example.uz             # saytni tashqaridan kuzatish uchun
TELEGRAM_BOT_TOKEN=...             # sayt serveridagi bilan bir xil bo'lsa bo'ladi
TELEGRAM_CHAT_ID=...
```

```bash
docker compose up -d --build
docker compose logs worker         # "Tayyor: bir vaqtda N ta javob"
```

### Hammasi ishlayaptimi

```bash
docker compose exec kuzatuv python -I /app/kuzatuv.py --holat    # ikkala serverda, har qatorda "joyida"
docker compose exec kuzatuv python -I /app/kuzatuv.py --sinov    # Telegram'ga sinov xabari
docker compose exec zaxira zaxira hozir                          # sayt serverida: birinchi zaxira
```

Keyin telefondan (mobil internet orqali) `https://oyin.example.uz` ni oching, o'qituvchi bo'lib kiring, bitta savolli o'yinni oxirigacha o'ynang. Lobbida "Kod tekshiruvchi ishlamayapti" yozuvi bo'lmasin.

Sayt ochilmasa: `docker compose logs web`. Sertifikat olinmagan bo'lsa, odatda DNS hali yangilanmagan yoki 80-port yopiq. Let's Encrypt xato urinishlarni ham sanaydi, shuning uchun avval sababni tuzating, keyin `docker compose restart web`.

## 6. Zaxira nusxa

Har kuni 03:30 da (`BACKUP_TIME`, `TIMEZONE`) baza nusxasi olinadi, shifrlanadi va **har safar vaqtincha bazaga tiklab, asli bilan solishtiriladi**. Shundan o'tmagan nusxa hisobga kirmaydi va Telegram'ga xabar ketadi. 14 kun saqlanadi. Server o'chiq bo'lib vaqt o'tib ketsa, yonishi bilan olinadi.

**Tashqi nusxa (`BACKUP_REMOTE`) sozlanmasa, zaxira faqat shu serverning diskida turadi: server yoki disk yo'qolsa, u ham yo'qoladi.** Kuzatuv buni haftada bir eslatadi.

- S3 ga mos xotira: bucket yarating (ochiq bo'lmasin), faqat shu bucket'ga huquqli kalit oling:
  `BACKUP_REMOTE=s3:https://s3.example.com/bucket-nomi/kod-oyini`, `BACKUP_S3_KEY_ID`, `BACKUP_S3_SECRET`.
- SFTP: `BACKUP_REMOTE=sftp:foydalanuvchi@zaxira.example.com:/papka/kod-oyini`, kalit va server izi `server/ssh/` da:

  ```bash
  mkdir -p server/ssh && ssh-keygen -t ed25519 -N '' -f server/ssh/id_ed25519     # .pub ni SFTP serverga qo'shing
  ssh-keyscan zaxira.example.com > server/ssh/known_hosts                         # izni hosting sahifasidagi bilan solishtiring
  sudo chown -R 70:70 server/ssh
  ```

Sozlamadan keyin `docker compose up -d` va `docker compose exec zaxira zaxira hozir`: "Tashqi nusxa yangilandi" chiqsin. Bucket'da versiyalash (versioning) bo'lsa, yoqing: serverga kirib olgan odam zaxirani ham o'chirib yubora olmasin.

| Buyruq (`docker compose exec zaxira ...`) | Nima qiladi |
| --- | --- |
| `zaxira hozir` | Hozir nusxa oladi |
| `zaxira royxat`, `zaxira royxat --tashqi` | Bor nusxalar |
| `zaxira tekshir`, `zaxira tekshir --tashqi` | Oxirgi nusxani vaqtincha bazaga tiklab solishtiradi. Asosiy bazaga tegmaydi, istalgan payt mumkin |

Ichki nusxa har kuni, tashqisi haftada bir o'zi tekshiriladi. Baribir **oyiga bir marta** `zaxira tekshir --tashqi` ni o'zingiz ham ishlatib ko'ring, **yarim yilda bir marta** esa sinov serverida (9-bo'lim) to'liq tiklab ko'ring: o'shanda parol ham, bu qo'llanma ham sinaladi.

### Tiklash

Shu serverda (masalan, ma'lumot xato bilan o'chirildi):

```bash
docker compose stop backend
docker compose exec zaxira zaxira royxat                  # kerakli nusxaning ID si
docker compose exec zaxira zaxira tikla --ustidan ID      # ID yozilmasa, eng yangisi
docker compose up -d
```

`--ustidan` siz to'la bazaga tegmaydi. Nusxa avval alohida bazaga tiklanadi va solishtiriladi, faqat keyin o'rni almashadi. Oldingi baza `kodoyini_eski_...` nomi bilan qoladi: hammasi joyida bo'lsa, buyruq ko'rsatgan `dropdb` bilan o'chiring, unda ham o'quvchilar ma'lumoti bor.

Yangi serverda (eskisi yo'qolgan): 2–4-bo'limlarni bajaring, `.env` ga **eski** `BACKUP_PASSWORD`, `JWT_SECRET`, `BACKUP_REMOTE` va uning kalitlarini yozing (SFTP bo'lsa `server/ssh/` ham), lekin `docker compose up` o'rniga:

```bash
docker compose build
docker compose up -d --wait postgres
docker compose run --rm --no-deps zaxira tikla --tashqi
docker compose up -d
```

Keyin DNS ni yangi manzilga o'zgartiring, WireGuard'da tekshiruvchi serverdagi `Endpoint` ni ham.

"Ombordagi eskilari buzilgan" xabari diskdagi zaxira fayllari buzilganini bildiradi. Avval disk sog'ligini tekshiring (hosting qo'llab-quvvatlashi). `zaxira tekshir --tashqi` o'tsa, mahalliy omborni qaytadan boshlang: `docker compose exec zaxira sh -c 'rm -rf /zaxira/*'`, keyin `zaxira hozir`.

## 7. Kuzatuv

Telegram'da `@BotFather` ga `/newbot` yozing va tokenni `.env` dagi `TELEGRAM_BOT_TOKEN` ga qo'ying. Botga (yoki u qo'shilgan guruhga) biror narsa yozing, keyin:

```bash
docker compose up -d kuzatuv
docker compose exec kuzatuv python -I /app/kuzatuv.py --chat-id     # chiqqan raqam: TELEGRAM_CHAT_ID (guruhda minus bilan)
docker compose up -d kuzatuv
```

Ikkala serverdagi kuzatuv bir-birini to'ldiradi: sayt serveri butunlay o'chsa, buni tekshiruvchi serveri aytadi, tekshiruvchi o'chsa, sayt serveri aytadi. Ikkalasi ham jim qolsa bilinishi uchun `MONITOR_PING_URL` ga tashqi "ping kelmay qoldi" xizmatining (masalan, healthchecks.io) manzilini yozsa bo'ladi, har serverga alohida.

Muammo boshlanganda bitta, tugaganda bitta xabar keladi, cho'zilsa har 6 soatda eslatma (`MONITOR_REMIND_HOURS`). Server qayta yonadigan 30 soniyacha uzilish uchun xabar ketmaydi.

| Xabar | Nima qilish kerak |
| --- | --- |
| Sayt: ulanib bo'lmadi | `docker compose ps`, `docker compose logs --tail 50 web`, keyin `docker compose up -d` |
| Sayt (tashqaridan), sayt serveridan esa xabar yo'q | Server o'chgan yoki internetdan uzilgan: hosting panelini oching. DNS va domen muddatini ham tekshiring |
| Server (backend) | `docker compose logs --tail 100 backend`. Baza yoki Redis ham ishlayaptimi: `docker compose ps`. So'ng `docker compose restart backend`: o'yinlar bazada, davom etadi |
| Kod tekshiruvchi | Tekshiruvchi serverida `docker compose ps` va `docker compose logs --tail 50 worker`. Saytdan `ping 10.0.0.2`. Shu payt javoblar baholanmaydi |
| Zaxira nusxa | Xabarning o'zida sabab bor, tafsiloti: `docker compose logs --tail 50 zaxira`. Tuzatib, `zaxira hozir` |
| Serverdan tashqaridagi zaxira | `docker compose logs --tail 50 zaxira`. Kalit, parol yoki tashqi xotiradagi joy. Sozlanmagan bo'lsa: 6-bo'lim |
| HTTPS sertifikat | Odatda bir necha hafta oldin o'zi yangilanadi. `docker compose logs web \| grep -i cert`, DNS va 80-port ochiqligi |
| Disk | `df -h`, `docker system df`. Eski yig'ish qoldiqlari: `docker image prune` va `docker builder prune` (ishlab turganlariga tegmaydi) |
| Xotira | `docker stats --no-stream`. Tez-tez bo'lsa, serverni kattalashtiring |
| Konteynerlar: o'chib yondi | `docker compose logs --tail 100 <nomi>`. Oxirgi yangilashdan keyin boshlangan bo'lsa, orqaga qaytaring |
| Konteyner: ishlamayapti | `docker compose up -d`, keyin `docker compose logs --tail 50 <nomi>` |

Loglar har xizmatda 30 MB dan oshmaydi, eskisi o'zi o'chadi. Ularda token, PIN va QR kodi yozilmaydi.

## 8. Yangilash va orqaga qaytarish

Dars yo'q paytda yangilang: sayt yarim daqiqacha uziladi. GitHub'da testlar yashil bo'lsin (Actions bo'limi), avval sinov serverida ko'ring.

```bash
git rev-parse --short HEAD                    # hozirgi versiya, yozib oling: ESKI
docker compose exec zaxira zaxira hozir       # royxat dan ID sini ham yozib oling
git pull
docker compose up -d --build
docker compose ps && docker compose exec kuzatuv python -I /app/kuzatuv.py --holat
```

Avval tekshiruvchi serverini (`git pull && docker compose up -d --build`), keyin saytni yangilang.

**Orqaga qaytarish.** Avval yangi versiya bazani o'zgartirganmi, qarang:

```bash
git diff --name-only ESKI HEAD -- backend/src/main/resources/db/migration
```

- **Hech narsa chiqmadi**, yoki fayllarda faqat yangi jadval, yangi indeks yoki bo'sh qolishi mumkin bo'lgan ustun qo'shilgan (`CREATE TABLE`, `CREATE INDEX`, `NOT NULL` siz `ADD COLUMN`): faqat kodni qaytaring, ma'lumot joyida qoladi.

  ```bash
  git checkout ESKI && docker compose up -d --build
  ```

- **Boshqa narsa bor** (`DROP`, `RENAME`, `NOT NULL`, `ALTER ... TYPE`, `UPDATE`, `DELETE`): eski kod yangi baza bilan ishlamaydi yoki jimgina xato qiladi. Yangilashdan oldingi zaxirani ham tiklang. Yangilashdan keyingi o'yinlar yo'qoladi:

  ```bash
  docker compose stop backend
  docker compose exec zaxira zaxira tikla --ustidan ID
  git checkout ESKI && docker compose up -d --build
  ```

- **`V4__question_types.sql` istisno:** unda `NOT NULL` va `DROP CONSTRAINT` bor, lekin zaxirani tiklash shart emas. Har yangi ustunning odatdagi qiymati bor, chegara esa faqat kengaygan: undan oldingi kod shu bazada ishlaydi (sinalgan), eski o'yinlar va hisobotlar joyida. Farqi: oldingi versiya test va to'g'ri/noto'g'ri savollarini tanimaydi, ularni testsiz kod savoli qilib ko'rsatadi, javoblari bazada saqlanib turadi. Shuning uchun orqaga qaytarilgan paytda bunday savoli bor o'yinlarni boshlamang va tahrirlamang. Yangi versiyaga qaytilsa, hammasi yana odatdagidek.

- **`V5__game_settings.sql` ham istisno:** unda ham `NOT NULL` bor, zaxirani tiklash shart emas. Faqat ustun va indeks qo'shiladi, har birining odatdagi qiymati bor yoki bo'sh qolishi mumkin: oldingi kod shu bazada ishlaydi (sinalgan). Farqi: oldingi versiya xona sozlamalarini bilmaydi. Orqaga qaytarilgan paytda ochiq turgan o'yinda savol matni telefonda yana ko'rinadi, taxallusni o'quvchi o'zi yozadi va avtomatik davom etish to'xtaydi (o'qituvchi tugma bilan davom ettiradi). Aralashtirilgan tartib joyida qoladi.

Ishonchingiz komil bo'lmasa, ikkinchi yo'lni avval sinov serverida bajarib ko'ring. Bazadagi migratsiyalarni qo'lda o'zgartirmang. Keyin yangi versiyaga qaytish: `git checkout main && git pull`.

## 9. Sinov serveri

Xuddi shu fayllar, boshqa kichik server (2 vCPU, 4 GB) va boshqa `.env`: `DOMAIN=sinov.example.uz`, hamma parollar yangi, `BACKUP_REMOTE` boshqa papka yoki bo'sh, `MONITOR_NAME=sinov`. Asosiy serverning `.env` ini ko'chirmang. Haqiqiy ma'lumot bilan tiklab ko'rgan bo'lsangiz, keyin serverni o'chiring: unda ham o'quvchilar ismi bor.

Sinovda tekshiruvchi shu serverning o'zida tursa bo'ladi: [`../judge/README.md`](../judge/README.md), "Bitta kompyuterda", `REDIS_BIND` esa `127.0.0.1` qoladi. Undagi buyruqlarda `-f docker-compose.judge.yml` aniq yozilgan, `COMPOSE_FILE` ularga xalaqit bermaydi. To'liq o'yinni tekshirish (istalgan kompyuterdan, bazada sinov ma'lumoti qoladi):

```bash
python3 backend/tools/sinov.py --real-judge --url https://sinov.example.uz
```

Serversiz, o'z kompyuteringizda xuddi shu sozlamalarni to'liq sinash (HTTPS, o'yin, zaxira va tiklash, xabarlar): `python3 server/sinov/test_server.py`.

## 10. Doimiy ishlar

| Qachon | Nima |
| --- | --- |
| Haftada | GitHub'dagi Dependabot takliflari: testlar yashil bo'lsa, qabul qiling va serverni yangilang |
| Oyda | `zaxira tekshir --tashqi`; `sudo apt update && sudo apt upgrade`, kerak bo'lsa dars yo'q paytda `sudo reboot` va `docker compose ps` |
| Yarim yilda | Sinov serverida to'liq tiklash |
| Yilda | Domen va serverlar to'lovi, `.env` dagi parollar nusxasi joyidami |
