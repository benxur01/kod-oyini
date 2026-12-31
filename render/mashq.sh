#!/bin/sh
# Faqat image yig'ishda (Dockerfile, "mashq" bosqichi): klasslar keshini yozish uchun backend bir marta yonadi va unda bitta to'liq
# o'yin o'tadi. Shusiz birinchi darsda 30 telefon birdan kirganda klasslar aynan o'sha paytda yuklanardi.
set -eu
baza=/tmp/baza
install -d -o postgres -g postgres "$baza" /run/postgresql
su postgres -s /bin/sh -c "initdb -D $baza -A trust > /dev/null && pg_ctl -D $baza -w -o '-c fsync=off' start > /dev/null && createdb kodoyini"
valkey-server --save '' --daemonize yes > /dev/null

# dev va soxta tekshiruvchi: sinov.py shularga tayanadi. Kesh faqat klasslar, sozlama unga yozilmaydi
export SPRING_PROFILES_ACTIVE=dev APP_JUDGE=fake DB_HOST=127.0.0.1 POSTGRES_USER=postgres POSTGRES_PASSWORD=yigish
export REDIS_PASSWORD='' SPRING_DATA_REDIS_URL=redis://127.0.0.1:6379 JWT_SECRET=faqat-image-yigilayotganda-ishlatiladi
export ALLOWED_ORIGINS=http://127.0.0.1 PUBLIC_URL=http://127.0.0.1
java @java.opts -XX:AOTCacheOutput=klasslar.aot -jar kod-oyini.jar &
backend=$!
python3 sinov.py
kill -TERM "$backend"
wait "$backend" || true
test -s klasslar.aot
su postgres -s /bin/sh -c "pg_ctl -D $baza -m immediate stop > /dev/null"
