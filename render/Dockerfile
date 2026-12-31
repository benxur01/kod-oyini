# Render'ning bepul serverida sinash uchun bitta image: sayt (Caddy) va backend birga. Qo'llanma: docs/render.md
# Haqiqiy serverda ishlatilmaydi, u yerda backend/Dockerfile va frontend/Dockerfile.
# Yig'ish loyiha ildizidan: docker build -f render/Dockerfile .
# Digest: yangi versiya o'zi kirib qolmaydi. Yangilash: ../backend/README.md, "Image'larni yangilash"
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS sayt
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend .
RUN npm run build && node scripts/server-fayllari.mjs /src/headers.caddy

FROM eclipse-temurin:25-jdk-alpine@sha256:22edbb1021420ae6e248519d1af07577742314d67d4c60fcbb2e285b7e47fa78 AS backend
WORKDIR /src
COPY backend/.mvn .mvn
COPY backend/mvnw backend/pom.xml ./
RUN ./mvnw -B -q dependency:go-offline
COPY backend/src src
RUN ./mvnw -B -q package -DskipTests && java -Djarmode=tools -jar target/kod-oyini.jar extract --destination /ilova

FROM caddy:2.11-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS caddy
RUN setcap -r /usr/bin/caddy
COPY frontend/Caddyfile render/render.caddy render/navbat.caddy /etc/caddy/
COPY --from=sayt /src/headers.caddy /etc/caddy/headers.caddy
# Sayt qoidalari haqiqiy serverniki bilan bitta fayldan. Farqi: HTTPS ni Render o'zi ochadi, backend shu konteynerda va
# so'rovlar unga navbat bilan boradi (navbat.caddy). Mijoz manzili CF-Connecting-IP da: X-Forwarded-For ning boshini Render'da
# istalgan mijoz o'zi yozib yubora oladi, CF-Connecting-IP ni esa Cloudflare yozadi, mijoz yuborganini rad etadi.
# Caddyfile o'zgarib, qator topilmay qolsa, yig'ish shu yerda to'xtaydi.
RUN cd /etc/caddy && sed -i \
      -e 's|^{$DOMAIN} {$|http://:{$PORT} {\n\timport render.caddy|' \
      -e 's|^\t\treverse_proxy backend:8080 {$|\t\treverse_proxy 127.0.0.1:8080 {\n\t\t\timport navbat.caddy 3|' Caddyfile \
    && grep -q 'import render.caddy' Caddyfile && grep -q 'import navbat.caddy' Caddyfile \
    && DOMAIN=example.com PORT=10000 caddy validate --config Caddyfile

FROM eclipse-temurin:25-jre-alpine@sha256:69c2a26e9894016e274c880fa542956d005b3755f84db765145185e87405bd89 AS asos
RUN addgroup -S app && adduser -S -G app app
WORKDIR /ilova
COPY --from=backend /ilova .
COPY render/java.opts .
# 0.1 protsessor va 512 MB uchun: ko'p oqim va ulanish bu yerda faqat xotira oladi. MAXCONNECTIONS: telefonlar tashlab ketgan
# WebSocket urinishlari Tomcat navbatida yig'ilib, qolgan hammani bir daqiqadan ko'p to'xtatib qo'ymasin (sinalgan)
ENV SPRING_PROFILES_ACTIVE=prod \
    APP_JUDGE=none \
    SERVER_ADDRESS=127.0.0.1 \
    SERVER_TOMCAT_THREADS_MAX=16 \
    SERVER_TOMCAT_THREADS_MINSPARE=4 \
    SERVER_TOMCAT_MAXCONNECTIONS=100 \
    SERVER_TOMCAT_ACCEPTCOUNT=10 \
    SPRING_DATASOURCE_HIKARI_MAXIMUMPOOLSIZE=5 \
    SPRING_LIFECYCLE_TIMEOUTPERSHUTDOWNPHASE=10s

# Backend shu yerda vaqtincha baza bilan yonib, bitta o'yin o'tkazadi va yuklangan klasslarini keshga yozadi (AOT cache):
# 0.1 protsessorda yonish ham, birinchi dars ham tezlashadi.
# Baza ham, uning paroli ham oxirgi image'ga o'tmaydi.
FROM asos AS mashq
RUN apk add --no-cache postgresql18 valkey python3
COPY render/mashq.sh backend/tools/sinov.py ./
RUN ./mashq.sh

FROM asos
COPY --from=mashq /ilova/klasslar.aot .
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY --from=caddy /etc/caddy /etc/caddy
COPY --from=sayt /src/dist /srv
COPY render/kutish.html /srv/kutish.html
COPY render/yoq.sh .
USER app
ENTRYPOINT ["./yoq.sh"]
