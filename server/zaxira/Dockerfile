# Zaxira nusxa: pg_dump va restic. Buyruqlar: docs/server.md, "Zaxira nusxa".
FROM restic/restic:0.20.0@sha256:c907f4b76cf63e41517573a37b0319ff78b83db524aac3401a1cf54521d8f2a4 AS restic

# Baza bilan bir xil image: pg_dump versiyasi bazanikidan orqada qolmaydi. Ikkalasini birga yangilang (docker-compose.yml).
FROM postgres:18-alpine@sha256:8b91ad9fee480dd9c050dd82285299bd6922db2a7cf19afb00fdb936ec561ce5
RUN apk add --no-cache jq openssh-client-default \
    && install -d -o postgres -g postgres -m 700 /zaxira /ish \
    && install -d -o postgres -g postgres -m 755 /holat
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY zaxira.sh /usr/local/bin/zaxira
COPY jadvallar.sql /usr/local/share/
USER postgres
WORKDIR /ish
ENTRYPOINT ["zaxira"]
CMD ["har-kuni"]
