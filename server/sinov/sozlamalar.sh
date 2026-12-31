#!/usr/bin/env bash
# Hech narsa yoqmasdan tekshiradi: compose fayllari (hamma birikmasi), GitHub workflow'lari, shell skriptlari.
set -euo pipefail
cd "$(dirname "$0")/../.."

# Haqiqiy .env o'qilmaydi: namunadagi qiymatlar va majburiy bo'sh maydonlar yetarli
env=$(mktemp)
trap 'rm -f "$env"' EXIT
{
  cat .env.example
  echo "DOMAIN=example.com"
  echo "BACKUP_PASSWORD=namuna"
  echo "JUDGE_REDIS_HOST=10.0.0.1"
  echo "JUDGE_REDIS_PASSWORD=namuna"
  echo "DOCKER_GID=999"
  echo "SINOV_CA=/dev/null"
} > "$env"

for fayllar in \
  "docker-compose.yml" \
  "docker-compose.yml docker-compose.prod.yml" \
  "docker-compose.yml docker-compose.prod.yml server/sinov/compose.yml" \
  "docker-compose.judge.yml" \
  "docker-compose.judge.yml docker-compose.judge.prod.yml" \
  "docker-compose.judge.yml docker-compose.judge.prod.yml server/sinov/compose.judge.yml"; do
  f=()
  for fayl in $fayllar; do f+=(-f "$fayl"); done
  env -i PATH="$PATH" HOME="$HOME" docker compose --env-file "$env" "${f[@]}" config --format json |
    python3 -c '
import json, sys
for nom, x in json.load(sys.stdin)["services"].items():
    if nom not in ("telegram", "s3"):
        assert x.get("logging", {}).get("options", {}).get("max-size"), f"{nom}: jurnal cheklanmagan"'
  echo "joyida: $fayllar"
done

docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667
echo "joyida: .github/workflows"
docker run --rm -v "$PWD:/mnt:ro" koalaman/shellcheck:stable@sha256:c9a9cafadb136460fb5a362f6d111427486be1762adb3493d80a56a53c1cc00f \
  server/zaxira/zaxira.sh server/sinov/sozlamalar.sh server/sinov/zaifliklar.sh render/yoq.sh render/mashq.sh
echo "joyida: skriptlar"
