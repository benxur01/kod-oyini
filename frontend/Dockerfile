# Sayt: yig'ilgan frontend va HTTPS veb-server (Caddy). Sozlama: Caddyfile.
# Digest: yangi versiya o'zi kirib qolmaydi. Yangilash: ../backend/README.md, "Image'larni yangilash"
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && node scripts/server-fayllari.mjs /src/headers.caddy

FROM caddy:2.11-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
# Root emas. Konteynerda 80 va 443 oddiy foydalanuvchiga ham ochiq, shuning uchun fayldagi imtiyoz ham kerak emas.
RUN setcap -r /usr/bin/caddy && mkdir -p /data/caddy /config/caddy && chown -R 1000:1000 /data /config
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/headers.caddy /etc/caddy/headers.caddy
COPY --from=build /src/dist /srv
# Sozlamadagi xato server ishga tushganda emas, yig'ishda chiqsin
RUN DOMAIN=example.com caddy validate --config /etc/caddy/Caddyfile
USER 1000:1000
