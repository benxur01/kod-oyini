#!/usr/bin/env bash
# Ma'lum zaifliklarni qidiradi, faqat tuzatilgan versiyasi chiqqan HIGH va CRITICAL.
#   server/sinov/zaifliklar.sh
# Xato beradi: o'zimiz tanlagan kutubxonalar (npm, pip, Java). Ularni yangilash bizning qo'limizda. Istisno: .trivyignore
# Faqat ko'rsatadi: tayyor image'lar (Alpine, PostgreSQL, Redis, Caddy...). Ular yangi digest chiqmaguncha tuzatilmaydi, doim qizil
# turgan tekshiruvga esa hech kim qaramay qo'yadi. Yangi digestni Dependabot har hafta taklif qiladi.
# Trivy action emas, digest bilan qotirilgan image: Docker soketi ham, GitHub tokeni ham berilmaydi.
set -euo pipefail
cd "$(dirname "$0")/../.."

TRIVY=aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36
ish=$(mktemp -d)
kesh=${TRIVY_CACHE:-$HOME/.cache/kodoyini-trivy}
mkdir -p "$kesh"
trap 'rm -rf "$ish"' EXIT
xato=0

trivy() {
  docker run --rm --user "$(id -u):$(id -g)" -v "$kesh:/kesh" -v "$ish:/ish:ro" -v "$PWD:/repo:ro" "$TRIVY" "$1" --cache-dir /kesh \
    --quiet --scanners vuln --ignore-unfixed --severity HIGH,CRITICAL --ignorefile /repo/.trivyignore "${@:2}"
}

# pom.xml emas: Trivy uni Maven Central'dan yuzlab so'rov bilan yig'adi va bloklanib qoladi. Java kutubxonalari tayyor jar'da ko'rinadi
echo "== kutubxonalar: npm, pip"
trivy fs --exit-code 1 --skip-files '**/pom.xml' --skip-dirs '**/node_modules' --skip-dirs '**/target' /repo || xato=1

echo "== kutubxonalar: Java"
echo 'services: {backend: {build: ./backend, image: kodoyini-zaiflik}}' |
  docker compose -p kodoyini-zaiflik --project-directory . --env-file /dev/null -f - build -q
docker save kodoyini-zaiflik -o "$ish/backend.tar"
docker image rm kodoyini-zaiflik > /dev/null
trivy image --exit-code 1 --pkg-types library --input /ish/backend.tar || xato=1

echo "== tayyor image'lar (faqat ma'lumot uchun, yangi digest chiqsa kamayadi)"
mapfile -t rasmlar < <(sed -nE '/ AS build$/d; s/^(FROM| *image:) ([^ ]+@sha256:[0-9a-f]+).*/\2/p' \
  docker-compose*.yml ./*/Dockerfile server/*/Dockerfile | sort -u)
for rasm in "${rasmlar[@]}"; do
  { trivy image --format json "$rasm" || echo '{}'; } | python3 -c '
import collections, json, sys
natija = json.load(sys.stdin)
soni = collections.Counter(z["Severity"] for r in natija.get("Results", []) for z in r.get("Vulnerabilities", []))
print(sys.argv[1] + ":", ", ".join(f"{n} {d}" for d, n in sorted(soni.items())) if natija else "tekshirib bo\x27lmadi", "" if soni or not natija else "toza")
' "${rasm%@*}"
done
[[ $xato == 0 ]] || echo "Kutubxonalarda tuzatilgan zaiflik bor, yuqoridagi jadvalga qarang" >&2
exit "$xato"
