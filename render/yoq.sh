#!/bin/sh
# Konteynerning asosiy jarayoni: Caddy va backendni yoqadi. Biri o'chsa, ikkinchisi ham to'xtaydi va konteyner o'chadi,
# Render uni qayta yoqadi.
set -eu

# Render beradigan manzil: CSP (headers.caddy), QR kod, CORS va WebSocket shundan
export DOMAIN="$RENDER_EXTERNAL_HOSTNAME" PUBLIC_URL="$RENDER_EXTERNAL_URL" ALLOWED_ORIGINS="$RENDER_EXTERNAL_URL"
export PORT="${PORT:-10000}" GOMEMLIMIT=48MiB XDG_DATA_HOME=/tmp XDG_CONFIG_HOME=/tmp
rm -f /tmp/tayyor

caddy run --config /etc/caddy/Caddyfile &
caddy=$!
# Backendga faqat shu konteynerdagi Caddy ulanadi. Redis manzili va paroli SPRING_DATA_REDIS_URL ichida
PORT=8080 TRUST_PROXY=true REDIS_PASSWORD='' java @java.opts -XX:AOTCache=klasslar.aot -jar kod-oyini.jar &
backend=$!

toxtatildi=
trap 'toxtatildi=1' TERM INT
# BusyBox'dagi "wait -n" ga ishonib bo'lmaydi (jarayon o'lganini sezmay qolgan), shuning uchun ikkalasi har 2 soniyada so'raladi
while [ -z "$toxtatildi" ] && kill -0 "$caddy" 2> /dev/null && kill -0 "$backend" 2> /dev/null; do
  if [ ! -e /tmp/tayyor ] && wget -qO /dev/null -T 5 http://127.0.0.1:8080/actuator/health 2> /dev/null; then
    touch /tmp/tayyor
  fi
  sleep 2 & wait $! || true
done

[ -n "$toxtatildi" ] || echo "Caddy yoki backend o'chib qoldi, konteyner to'xtatilyapti" >&2
# Avval backend: boshlangan so'rovlarning javobi Caddy orqali chiqib ulguradi
kill -TERM "$backend" 2> /dev/null || true
wait "$backend" || true
kill -TERM "$caddy" 2> /dev/null || true
wait "$caddy" || true
[ -n "$toxtatildi" ]
