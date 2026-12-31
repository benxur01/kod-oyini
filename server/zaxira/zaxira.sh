#!/usr/bin/env bash
# Zaxira nusxa: bazani oladi, shifrlab saqlaydi, har safar vaqtincha bazaga tiklab solishtiradi. docs/server.md
#   zaxira har-kuni                          har kuni BACKUP_TIME da (konteynerning o'zi shuni bajaradi)
#   zaxira hozir                             hozir bitta nusxa
#   zaxira royxat [--tashqi]                 bor nusxalar
#   zaxira tekshir [--tashqi] [id]           nusxani vaqtincha bazaga tiklab solishtiradi, asosiy bazaga tegmaydi
#   zaxira tikla [--tashqi] [--ustidan] [id] asosiy bazani nusxadan tiklaydi
set -Eeuo pipefail
umask 077

MAHALLIY=/zaxira
TASHQI=${BACKUP_REMOTE:-}
HOLAT=/holat          # kuzatuv shu papkani o'qiydi
ISH=/ish              # shifrlanmagan dump faqat shu yerda, ish tugashi bilan o'chadi
SAQLASH_KUNI=14
export RESTIC_CACHE_DIR=$ISH/kesh RESTIC_PASSWORD=${BACKUP_PASSWORD:-} RESTIC_FROM_PASSWORD=${BACKUP_PASSWORD:-}
export AWS_ACCESS_KEY_ID=${BACKUP_S3_KEY_ID:-} AWS_SECRET_ACCESS_KEY=${BACKUP_S3_SECRET:-}
# Yig'indi vaqt mintaqasi va sana ko'rinishiga bog'liq bo'lmasin
export PGOPTIONS="-c timezone=UTC -c datestyle=ISO -c extra_float_digits=1 -c client_min_messages=warning"

yoz() { echo "$(date '+%F %T') $*"; }
xato() { yoz "XATO: $*" >&2; exit 1; }
holat() { printf '%s\n' "$2" > "$HOLAT/.$1" && chmod 644 "$HOLAT/.$1" && mv "$HOLAT/.$1" "$HOLAT/$1"; }
sql() { psql -X -q -At -v ON_ERROR_STOP=1 "$@"; }

# Faqat o'qiydigan qisqa buyruqlar --no-lock bilan: zaxira ishi (check, prune) omborni daqiqalab band qiladi, o'ldirilgan
# ishning qulfi esa o'zi yo'qolmaydi. Ular o'zi ham qulf qo'ymaydi, aks holda shu payt ishlayotgan prune yiqilardi
ombor() {  # ombor mahalliy|tashqi restic buyrug'i...
  local qayer=$1; shift
  if [[ $qayer == mahalliy ]]; then
    restic -q -r "$MAHALLIY" "$@"
  else
    restic -q -r "$TASHQI" --retry-lock 5m \
      -o sftp.args="-i /ssh/id_ed25519 -o UserKnownHostsFile=/ssh/known_hosts -o StrictHostKeyChecking=yes -o BatchMode=yes" "$@"
  fi
}

ombor_och() {  # yo'q bo'lsa yaratadi (kod 10). Boshqa xato, masalan boshqa parol, jimgina yangi ombor ochmaydi
  local kod=0
  ombor "$1" cat config --no-lock > /dev/null 2> "$ISH/ombor-xato" || kod=$?
  if [[ $kod == 10 ]]; then
    if [[ $1 == mahalliy ]]; then ombor mahalliy init; else ombor tashqi init --from-repo "$MAHALLIY" --copy-chunker-params; fi
  elif [[ $kod != 0 ]]; then
    cat "$ISH/ombor-xato" >&2
    return 1
  fi
}

tozala() {
  [[ -d $ISH/pg ]] && pg_ctl -D "$ISH/pg" -m immediate stop > /dev/null 2>&1
  rm -rf "$ISH/nusxa" "$ISH/tiklash" "$ISH/pg" "$ISH/tayyor" "$ISH/initdb" "$ISH/ombor-xato"
}

band_qil() {  # bir vaqtda bitta ish, boshqa konteynerdan ishga tushirilganda ham
  exec 9> "$HOLAT/.qulf"
  flock -n 9 || { yoz "Boshqa zaxira ishi tugashi kutilmoqda"; timeout 3600 flock 9 || xato "boshqa zaxira ishi bir soatda ham tugamadi"; }
  tozala || true
  trap 'tozala || true' EXIT
}

oxirgi() {  # so'ralgan yoki eng yangi tekshirilgan nusxa
  local id
  id=$(ombor "$1" snapshots --no-lock --json --tag yaxshi | jq -r --arg id "${2:-}" \
    '[.[] | select($id == "" or (.id | startswith($id)))] | sort_by(.time) | last | .short_id // ""')
  [[ $id ]] || xato "tekshirilgan nusxa topilmadi${2:+: $2}. Ro'yxat: zaxira royxat"
  echo "$id"
}

nusxani_yoy() {  # nusxani_yoy qayer id: dump va jadvallar.txt $ISH/tiklash ga chiqadi
  rm -rf "$ISH/tiklash"
  ombor "$1" restore "$2:$ISH/nusxa" --target "$ISH/tiklash" --verify > /dev/null
  [[ -s $ISH/tiklash/baza.dump && -s $ISH/tiklash/jadvallar.txt ]]
}

solishtir() {  # solishtir baza nomi: tiklangan baza dump paytidagi bilan bir xilmi
  sql -d "$1" -f /usr/local/share/jadvallar.sql > "$ISH/tiklash/tiklangan.txt"
  diff "$ISH/tiklash/jadvallar.txt" "$ISH/tiklash/tiklangan.txt"
}

tiklab_solishtir() {  # shu konteyner ichida vaqtincha PostgreSQL, asosiy bazaga ulanmaydi
  nusxani_yoy "$1" "$2"
  initdb -D "$ISH/pg" -U tekshiruv -A trust -E UTF8 --locale-provider=builtin --locale=C.UTF-8 --no-sync \
    > "$ISH/initdb" 2>&1 || { cat "$ISH/initdb" >&2; return 1; }
  pg_ctl -D "$ISH/pg" -w -l "$ISH/pg/jurnal" \
    -o "-c listen_addresses= -c unix_socket_directories=$ISH/pg -c fsync=off -c shared_buffers=32MB" start > /dev/null
  (
    export PGHOST=$ISH/pg PGUSER=tekshiruv PGPASSWORD=
    createdb tekshiruv
    pg_restore --no-owner --no-privileges --exit-on-error -d tekshiruv "$ISH/tiklash/baza.dump"
    solishtir tekshiruv
  )
  pg_ctl -D "$ISH/pg" -m immediate stop > /dev/null
  rm -rf "$ISH/pg"
}

qatorlar() { awk -F'|' '{ n += $2 } END { print n + 0 }' "$1"; }

hozir() {
  band_qil
  BOSQICH="ichki xato"
  trap 'kod=$?; tozala || true; if [[ $kod != 0 ]]; then holat xato "$BOSQICH"; yoz "ZAXIRA XATOSI: $BOSQICH" >&2; fi' EXIT

  BOSQICH="BACKUP_PASSWORD yo'q yoki juda qisqa"
  [[ ${#RESTIC_PASSWORD} -ge 16 ]]
  BOSQICH="zaxira ombori ochilmadi (disk to'lgan yoki BACKUP_PASSWORD o'zgargan)"
  ombor_och mahalliy
  ombor mahalliy unlock --remove-all  # yo'lda uzilgan ishdan qolgan. Boshqa ish yo'qligini band_qil ta'minlaydi
  # Oldingi safar tekshirilmay uzilib qolganlari hisobga kirmaydi
  local eski
  for eski in $(ombor mahalliy snapshots --json --tag yangi | jq -r '.[].id'); do ombor mahalliy forget "$eski"; done

  BOSQICH="bazadan nusxa olinmadi (pg_dump)"
  mkdir "$ISH/nusxa"
  # Yig'indi ham, dump ham bazaning bitta lahzasidan olinadi: dars paytida ham farq chiqmaydi.
  # --compress=0: siqish va takrorni topishni restic bajaradi
  sql <<SQL
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT pg_export_snapshot() AS lahza \gset
\setenv LAHZA :lahza
\o $ISH/nusxa/jadvallar.txt
\i /usr/local/share/jadvallar.sql
\o
\! pg_dump --snapshot="\$LAHZA" --format=custom --compress=0 --no-owner --no-privileges -f $ISH/nusxa/baza.dump && touch $ISH/tayyor
COMMIT;
SQL
  [[ -f $ISH/tayyor ]]
  pg_restore --list "$ISH/nusxa/baza.dump" > /dev/null

  BOSQICH="baza bo'sh: jadvallar yo'q"
  grep -q '^flyway_schema_history|[1-9]' "$ISH/nusxa/jadvallar.txt"
  grep -q '^teacher|' "$ISH/nusxa/jadvallar.txt"
  BOSQICH="bazadagi hamma o'qituvchi yo'qolgan, oldingi nusxada bor edi. Ataylab bo'lsa: zaxira hozir --bosh-baza"
  if [[ ${1:-} != --bosh-baza && -f $HOLAT/jadvallar.txt ]] && grep -q '^teacher|[1-9]' "$HOLAT/jadvallar.txt"; then
    grep -q '^teacher|[1-9]' "$ISH/nusxa/jadvallar.txt"
  fi

  BOSQICH="nusxa omborga yozilmadi (disk to'lgan bo'lishi mumkin)"
  ombor mahalliy backup --host kod-oyini --tag yangi "$ISH/nusxa"
  local id
  id=$(ombor mahalliy snapshots --json --tag yangi | jq -r 'last.short_id')
  local soni
  soni=$(qatorlar "$ISH/nusxa/jadvallar.txt")
  cp "$ISH/nusxa/jadvallar.txt" "$HOLAT/.jadvallar.txt"
  rm -rf "$ISH/nusxa"

  BOSQICH="olingan nusxa qayta tiklanmadi yoki bazadan farq qildi"
  tiklab_solishtir mahalliy "$id"
  ombor mahalliy tag --set yaxshi "$id"
  mv "$HOLAT/.jadvallar.txt" "$HOLAT/jadvallar.txt"
  holat oxirgi_yaxshi "$(date +%s)"
  yoz "Zaxira tayyor: $soni qator, tiklab solishtirildi"

  BOSQICH="eski nusxalar o'chirilmadi"
  eskilarni_ochir mahalliy
  tashqariga

  # Yangi nusxa butun bo'lsa ham eskilari diskda buzilgan bo'lishi mumkin
  BOSQICH="yangi nusxa yaxshi, lekin ombordagi eskilari buzilgan (docs/server.md)"
  if ! ombor mahalliy check --read-data-subset=2G > "$ISH/ombor-xato" 2>&1; then
    head -n 5 "$ISH/ombor-xato" >&2
    return 1
  fi
  rm -f "$HOLAT/xato"
}

# 14 kundan eskisi o'chadi, lekin yangi nusxa olinmay qo'ysa ham oxirgi 14 kunligi qoladi
eskilarni_ochir() {
  ombor "$1" forget --tag yaxshi --group-by host --keep-within "${SAQLASH_KUNI}d" --keep-daily "$SAQLASH_KUNI" --prune
}

tashqariga() {
  if [[ ! $TASHQI ]]; then
    holat tashqi sozlanmagan
    yoz "DIQQAT: nusxa faqat shu serverda. Server yo'qolsa, nusxa ham yo'qoladi. BACKUP_REMOTE ni sozlang."
    return
  fi
  holat tashqi sozlangan
  # Alohida jarayon: tashqi xotira ishlamasa ham mahalliy nusxa yaxshi hisoblanadi
  if timeout 3h "$0" _tashqariga; then
    rm -f "$HOLAT/tashqi_xato"
    holat tashqi_yaxshi "$(date +%s)"
    yoz "Tashqi nusxa yangilandi"
  else
    holat tashqi_xato "serverdan tashqaridagi nusxa yangilanmadi"
    yoz "TASHQI NUSXA YANGILANMADI" >&2
  fi
}

_tashqariga() {
  ombor_och tashqi
  ombor tashqi unlock
  ombor tashqi copy --from-repo "$MAHALLIY" --tag yaxshi
  eskilarni_ochir tashqi
  # Haftada bir marta tashqaridagi nusxaning o'zi ham tiklab ko'riladi
  if (( $(date +%s) - $(cat "$HOLAT/tashqi_tekshirildi" 2> /dev/null || echo 0) > 7 * 86400 - 3600 )); then
    trap 'tozala || true' EXIT
    tiklab_solishtir tashqi "$(oxirgi tashqi)"
    holat tashqi_tekshirildi "$(date +%s)"
    yoz "Tashqi nusxa tiklab solishtirildi"
  fi
}

tikla() {
  local qayer=$1 ustidan=$2 id baza=$PGDATABASE yangi eski
  band_qil
  sql -d postgres -c 'SELECT 1' > /dev/null || xato "bazaga ulanib bo'lmadi: docker compose up -d postgres"
  if [[ ! $(sql -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$baza'") ]]; then createdb "$baza"; fi
  if [[ $(sql -d postgres -c "SELECT count(*) FROM pg_stat_activity WHERE datname = '$baza' AND backend_type = 'client backend'") != 0 ]]; then
    xato "bazaga kimdir ulangan. Avval backendni to'xtating: docker compose stop backend"
  fi
  mkdir -p "$ISH/tiklash"
  # So'rov xato bersa, shu yerda to'xtaydi: bilib bo'lmagan baza "bo'sh" deb hisoblanmasin
  sql -f /usr/local/share/jadvallar.sql > "$ISH/tiklash/hammasi.txt"
  sed '/^flyway_schema_history|/d' "$ISH/tiklash/hammasi.txt" > "$ISH/tiklash/hozirgi.txt"
  local bor
  bor=$(qatorlar "$ISH/tiklash/hozirgi.txt")
  if [[ $bor != 0 && $ustidan != ha ]]; then
    xato "bazada ma'lumot bor ($bor qator), hech narsa o'zgartirilmadi. Baribir almashtirish: zaxira tikla --ustidan"
  fi

  ombor_och "$qayer"
  id=$(oxirgi "$qayer" "${3:-}")
  yoz "Nusxa $id o'qilmoqda"
  nusxani_yoy "$qayer" "$id"
  # Yangi nomdagi bazaga tiklanadi va solishtiriladi, faqat keyin nomlar almashadi: yarim yo'lda uzilsa eskisi joyida qoladi
  yangi=${baza}_yangi eski=${baza}_eski_$(date +%Y%m%d_%H%M%S)
  dropdb --if-exists "$yangi"
  createdb -T template0 "$yangi"
  pg_restore --no-owner --no-privileges --exit-on-error --single-transaction -d "$yangi" "$ISH/tiklash/baza.dump"
  solishtir "$yangi" || xato "tiklangan baza nusxadagi bilan bir xil emas, asosiy baza o'zgartirilmadi"
  sql -d postgres --single-transaction -c "ALTER DATABASE \"$baza\" RENAME TO \"$eski\"" -c "ALTER DATABASE \"$yangi\" RENAME TO \"$baza\""
  yoz "Tiklandi: $(qatorlar "$ISH/tiklash/tiklangan.txt") qator, nusxadagi bilan bir xil"
  if [[ $bor == 0 ]]; then
    dropdb "$eski"
  else
    yoz "Oldingi baza saqlab qo'yildi: $eski. Hammasi joyida bo'lsa o'chiring: docker compose exec zaxira dropdb $eski"
  fi
  yoz "Endi: docker compose up -d"
}

har_kuni() {
  trap 'exit 0' TERM INT
  local vaqt=${BACKUP_TIME:-03:30} muddat
  [[ $vaqt =~ ^([01][0-9]|2[0-3]):[0-5][0-9]$ ]] || xato "BACKUP_TIME noto'g'ri: $vaqt (masalan 03:30)"
  yoz "Har kuni $vaqt da ($(date +%Z)), $SAQLASH_KUNI kun saqlanadi"
  [[ $TASHQI ]] || yoz "DIQQAT: BACKUP_REMOTE sozlanmagan, nusxa faqat shu serverda turadi"
  if [[ $TASHQI ]]; then holat tashqi sozlangan; else holat tashqi sozlanmagan; fi
  while true; do
    # Oxirgi belgilangan vaqtdan keyin nusxa olinmagan bo'lsa (server o'chiq bo'lganda ham), hozir olinadi
    muddat=$(date -d "$(date +%F) $vaqt" +%s)
    if (( muddat > $(date +%s) )); then muddat=$((muddat - 86400)); fi
    if (( $(cat "$HOLAT/oxirgi_yaxshi" 2> /dev/null || echo 0) < muddat )); then
      if [[ ! -f $HOLAT/oxirgi_yaxshi ]] && ! sql -c 'SELECT 1 FROM flyway_schema_history LIMIT 1' > /dev/null 2>&1; then
        yoz "Baza hali tayyor emas, kutilmoqda"
      elif ! "$0" hozir; then
        yoz "30 daqiqadan keyin yana uriniladi"
        sleep 1740 & wait $!
      fi
    fi
    sleep 60 & wait $!
  done
}

buyruq=${1:-}; shift || true
qayer=mahalliy ustidan=yoq qolgan=()
if [[ $buyruq != hozir ]]; then
  for soz in "$@"; do
    case $soz in
      --tashqi) [[ $TASHQI ]] || xato "BACKUP_REMOTE sozlanmagan"; qayer=tashqi ;;
      --ustidan) ustidan=ha ;;
      -*) xato "noma'lum: $soz" ;;
      *) qolgan+=("$soz") ;;
    esac
  done
fi
case $buyruq in
  har-kuni) har_kuni ;;
  hozir) hozir "$@" ;;
  _tashqariga) _tashqariga ;;
  royxat) ombor "$qayer" snapshots --no-lock --compact --tag yaxshi ;;
  tekshir) band_qil; id=$(oxirgi "$qayer" "${qolgan[0]:-}"); tiklab_solishtir "$qayer" "$id"
    yoz "Nusxa $id to'liq tiklandi va bazaning o'sha paytdagi holati bilan bir xil ($(qatorlar "$ISH/tiklash/jadvallar.txt") qator)" ;;
  tikla) tikla "$qayer" "$ustidan" "${qolgan[0]:-}" ;;
  *) sed -n '2,8p' "$0"; exit 2 ;;
esac
