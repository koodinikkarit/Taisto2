#!/usr/bin/env bash
set -euo pipefail

: "${TAISTO_PASSWORD:?Aseta TAISTO_PASSWORD-ymparistomuuttuja ennen skriptin ajoa}"
# Include UTF-8 non-breaking spaces and BOM, which JS trim() treats as space.
if [[ "$TAISTO_PASSWORD" =~ ^([[:space:]]|$'\xc2\xa0'|$'\xe2\x80\x87'|$'\xe2\x80\xaf'|$'\xef\xbb\xbf')+$ ]]; then
  echo "TAISTO_PASSWORD ei saa koostua pelkistä tyhjämerkeistä." >&2
  exit 1
fi

IMAGE="${TAISTO_IMAGE:-ghcr.io/koodinikkarit/taisto2:latest}"
CONTAINER_NAME="${TAISTO_CONTAINER_NAME:-taisto}"
DATABASE_DIR="${TAISTO_DATABASE_DIR:-/home/taisto/database}"
HOST_PORT="${TAISTO_HOST_PORT:-1337}"
AUDIT_RETENTION_DAYS="${TAISTO_AUDIT_RETENTION_DAYS:-90}"

die() { echo "$*" >&2; exit 1; }

[[ "$CONTAINER_NAME" =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]] || die 'TAISTO_CONTAINER_NAME: virheellinen nimi.'
[[ "$DATABASE_DIR" == /* && "$DATABASE_DIR" != *,* && "$DATABASE_DIR" != *$'\n'* && "$DATABASE_DIR" != / ]] ||
  die 'TAISTO_DATABASE_DIR: anna tietokantahakemiston absoluuttinen polku ilman pilkkua.'

# Read only the non-secret settings identified below. Never dump .Config.Env.
old_id=""
old_value() {
  local entry
  entry=$(docker inspect --type=container --format \
    "{{range .Config.Env}}{{if eq (index (split . \"=\") 0) \"$1\"}}{{println .}}{{end}}{{end}}" "$old_id") || return 1
  printf '%s' "${entry#*=}"
}
# Auto-reuse only standard, read-only bind mounts. An unsupported mount
# must never silently turn a Drive backup into a local-only one.
reuse_mount() {
  local name=$1 target=$2 source configured
  configured=$(old_value "$name")
  [[ -n "$configured" ]] || return 0
  [[ "$configured" == "$target" ]] || die "Tarkista nykyinen $name: tuntematon liitospolku."
  source=$(docker inspect --type=container --format \
    "{{range .Mounts}}{{if and (eq .Type \"bind\") (eq .Destination \"$target\") (not .RW)}}{{println .Source}}{{end}}{{end}}" "$old_id")
  [[ -n "$source" && -r "$source" && -f "$source" ]] || die "Tarkista $name: liitosta ei voitu säilyttää."
  if [[ -n "${!name:-}" && ! "${!name}" -ef "$source" ]]; then
    die "Nykyisen kontin $name ei vastaa annettua tiedostoa. Tee avaimen vaihto erikseen."
  fi
  printf -v "$name" '%s' "$source"
}

container_names=$(docker container ls --all --format '{{.Names}}')
if grep -Fxq -- "$CONTAINER_NAME" <<< "$container_names"; then
  old_id=$(docker inspect --type=container --format '{{.Id}}' "$CONTAINER_NAME")
  mount=$(docker inspect --type=container --format \
    '{{range .Mounts}}{{if and (eq .Type "bind") (eq .Destination "/usr/src/database") .RW}}{{println .Source}}{{end}}{{end}}' "$old_id")
  [[ -n "$mount" && "$mount" -ef "$DATABASE_DIR" ]] ||
    die 'Nykyisen kontin tietokantaliitos ei vastaa TAISTO_DATABASE_DIR-hakemistoa. Päivitys keskeytettiin.'
  db_path=$(old_value TAISTO_DATABASE_PATH)
  case "$db_path" in
    ""|./database/taisto.sqlite|database/taisto.sqlite|/usr/src/database/taisto.sqlite) ;;
    *) die 'Nykyisellä kontilla on erillinen TAISTO_DATABASE_PATH. Tee päivitys käsin.' ;;
  esac
  [[ -f "$DATABASE_DIR/taisto.sqlite" ]] || die 'Nykyisen kontin SQLite-kanta puuttuu. Varmista ja muunna mahdollinen database.json ennen päivitystä.'
  if [[ -z "${TAISTO_HOST_PORT:-}" ]]; then
    binding=$(docker inspect --type=container --format \
      '{{range (index .HostConfig.PortBindings "80/tcp")}}{{println .HostIp .HostPort}}{{end}}' "$old_id")
    [[ -n "$binding" && "$binding" != *$'\n'* ]] || die 'Aseta TAISTO_HOST_PORT: nykyistä porttimääritystä ei voitu säilyttää.'
    read -r address port <<< "$binding"
    if [[ -z "$port" ]]; then HOST_PORT=$address
    elif [[ "$address" == *:* ]]; then HOST_PORT="[$address]:$port"
    else HOST_PORT="$address:$port"
    fi
  fi
  if [[ -z "${TAISTO_AUDIT_RETENTION_DAYS:-}" ]]; then
    retention=$(old_value TAISTO_AUDIT_RETENTION_DAYS)
    AUDIT_RETENTION_DAYS=${retention:-90}
  fi
  if [[ -z "${TAISTO_USER:-}" ]]; then TAISTO_USER=$(old_value TAISTO_USER); fi
  reuse_mount TAISTO_SECRET_KEY_FILE /run/secrets/taisto-secrets.key
  reuse_mount BACKUP_OAUTH_FILE /run/secrets/drive-oauth.json
  reuse_mount BACKUP_AGE_RECIPIENT_FILE /run/secrets/drive-age-recipient.txt
  reuse_mount BACKUP_KEY_FILE /run/secrets/drive-backup.key
fi
TAISTO_AUDIT_RETENTION_DAYS=$AUDIT_RETENTION_DAYS
TAISTO_USER=${TAISTO_USER:-taisto}
export TAISTO_AUDIT_RETENTION_DAYS TAISTO_PASSWORD TAISTO_USER

if [[ ! "$AUDIT_RETENTION_DAYS" =~ ^[0-9]{1,4}$ ]] || (( 10#$AUDIT_RETENTION_DAYS > 3650 )); then
  echo "TAISTO_AUDIT_RETENTION_DAYS: anna kokonaisluku 0–3650." >&2
  exit 1
fi
# Keep existing address-qualified bindings, e.g. 127.0.0.1:1337.
port_number="${HOST_PORT##*:}"
if [[ ! "$port_number" =~ ^[0-9]{1,5}$ ]] || (( 10#$port_number < 1 || 10#$port_number > 65535 )); then
  echo "TAISTO_HOST_PORT: anna portti 1–65535." >&2
  exit 1
fi

secret_args=()
if [[ -n "${TAISTO_SECRET_KEY_FILE:-}" ]]; then
  if [[ "$TAISTO_SECRET_KEY_FILE" != /* || "$TAISTO_SECRET_KEY_FILE" == *,* || "$TAISTO_SECRET_KEY_FILE" == *$'\n'* || ! -f "$TAISTO_SECRET_KEY_FILE" || ! -r "$TAISTO_SECRET_KEY_FILE" ]]; then
    die 'TAISTO_SECRET_KEY_FILE: anna luettavan 32-tavuisen avaintiedoston absoluuttinen polku ilman pilkkua.'
  fi
  secret_args+=(--mount "type=bind,source=$TAISTO_SECRET_KEY_FILE,target=/run/secrets/taisto-secrets.key,readonly" -e TAISTO_SECRET_KEY_FILE=/run/secrets/taisto-secrets.key)
fi

if [[ -n "${BACKUP_KEY_FILE:-}" && -n "${BACKUP_AGE_RECIPIENT_FILE:-}" ]]; then
  die 'Valitse vain yksi: BACKUP_AGE_RECIPIENT_FILE tai BACKUP_KEY_FILE.'
fi
drive_key=${BACKUP_AGE_RECIPIENT_FILE:-${BACKUP_KEY_FILE:-}}
if [[ -z "$drive_key" && ( -e "$DATABASE_DIR/taisto.sqlite" || -n "${BACKUP_OAUTH_FILE:-}" ) ]]; then
  die 'Ennen päivitystä tarvitaan salattu varmistus. Aseta BACKUP_AGE_RECIPIENT_FILE tai BACKUP_KEY_FILE.'
fi
if [[ -n "$drive_key" ]]; then
  for file in "$drive_key" "${BACKUP_OAUTH_FILE:-}"; do
    [[ -n "$file" ]] || continue
    if [[ "$file" != /* || "$file" == *,* || "$file" == *$'\n'* || ! -f "$file" || ! -r "$file" ]]; then
      die 'Anna varmistusavaimen ja mahdollisen OAuth-tiedoston luettavat absoluuttiset polut ilman pilkkua.'
    fi
  done
  if [[ "$drive_key" -ef "${TAISTO_SECRET_KEY_FILE:-$DATABASE_DIR/taisto-secrets.key}" ]]; then
    die 'Taiston salausavaimen ja varmistusavaimen pitää olla eri tiedostoissa.'
  fi
  if [[ -n "${BACKUP_OAUTH_FILE:-}" ]]; then
    secret_args+=(--mount "type=bind,source=$BACKUP_OAUTH_FILE,target=/run/secrets/drive-oauth.json,readonly" -e BACKUP_OAUTH_FILE=/run/secrets/drive-oauth.json)
  fi
  if [[ -n "${BACKUP_AGE_RECIPIENT_FILE:-}" ]]; then
    # Never mount an age identity. Check the recipient checksum with age below.
    if ! LC_ALL=C awk '{ sub(/\r$/, ""); if (length != 62 || !/^age1[023456789acdefghjklmnpqrstuvwxyz]+$/) exit 1 } END { if (NR != 1) exit 1 }' "$drive_key"; then
      echo "BACKUP_AGE_RECIPIENT_FILE: anna yksi julkinen age1-avain, ei yksityistä avainta." >&2
      exit 1
    fi
    secret_args+=(--mount "type=bind,source=$drive_key,target=/run/secrets/drive-age-recipient.txt,readonly" -e BACKUP_AGE_RECIPIENT_FILE=/run/secrets/drive-age-recipient.txt)
  else
    secret_args+=(--mount "type=bind,source=$drive_key,target=/run/secrets/drive-backup.key,readonly" -e BACKUP_KEY_FILE=/run/secrets/drive-backup.key)
  fi
fi

mkdir -p -m 0700 -- "$DATABASE_DIR"
db_user=$(stat -Lc '%u:%g' -- "$DATABASE_DIR")
if [[ ! "$db_user" =~ ^[1-9][0-9]*:[1-9][0-9]*$ ]]; then
  echo "Tietokantahakemiston omistaja tai ryhmä on root. Määritä hakemistolle Taiston oma käyttäjä ja ryhmä ennen päivitystä." >&2
  exit 1
fi

# Serialize updater invocations without locking the live SQLite database.
exec 9<"$DATABASE_DIR"
flock -n 9 || die 'Tietokantahakemistoa päivitetään jo tai flock ei ole käytettävissä.'
if [[ ! -e "$DATABASE_DIR/taisto.sqlite" && ( -e "$DATABASE_DIR/database.json" || -e "$DATABASE_DIR/taisto.sqlite-wal" || -e "$DATABASE_DIR/taisto.sqlite-journal" ) ]]; then
  die 'SQLite-kanta puuttuu, mutta tietokantahakemisto ei ole tyhjä. Varmista ja muunna vanha kanta käsin.'
fi
runtime_args=(
  --user "$db_user" --security-opt=no-new-privileges
  --mount "type=bind,source=$DATABASE_DIR,target=/usr/src/database"
  -e TAISTO_USER -e TAISTO_PASSWORD -e TAISTO_AUDIT_RETENTION_DAYS
  "${secret_args[@]}"
)

echo "Ladataan image $IMAGE..."
docker pull "$IMAGE"
image_id=$(docker image inspect --format '{{.Id}}' "$IMAGE")

# Check actual bind-mount permissions under the future runtime UID, without
# opening SQLite, modifying files or starting a second instance of Taisto.
if ! docker run --rm --network none --read-only "${runtime_args[@]}" --entrypoint sh "$image_id" -ec '
  test -r /usr/src/scripts/backup.cjs || exit 1
  cd /usr/src/database
  test -r . && test -w . && test -x . || exit 1
  owned_file() {
    test ! -L "$1" && test -f "$1" && test -r "$1" && test -w "$1" &&
      test "$(stat -c %u:%h "$1")" = "$(id -u):1"
  }
  for file in taisto.sqlite taisto.sqlite-wal taisto.sqlite-shm taisto.sqlite-journal; do
    if [ -e "$file" ] || [ -L "$file" ]; then
      owned_file "$file" || exit 1
    fi
  done
  if [ ! -e taisto.sqlite ] && [ -e database.json ]; then exit 1; fi
  key=${TAISTO_SECRET_KEY_FILE:-taisto-secrets.key}
  if [ -n "${TAISTO_SECRET_KEY_FILE:-}" ]; then
    test -f "$key" && test -r "$key" || exit 1
  elif [ -e "$key" ] || [ -L "$key" ]; then
    owned_file "$key" || exit 1
  fi
  if [ -e "$key" ]; then test "$(stat -Lc %s "$key")" = 32 || exit 1; fi
  for secret in "${BACKUP_OAUTH_FILE:-}" "${BACKUP_KEY_FILE:-}" "${BACKUP_AGE_RECIPIENT_FILE:-}"; do
    if [ -n "$secret" ]; then test -f "$secret" && test -r "$secret" || exit 1; fi
  done
  if [ -n "${BACKUP_KEY_FILE:-}" ]; then test "$(stat -Lc %s "$BACKUP_KEY_FILE")" = 32 || exit 1; fi
  if [ -n "${BACKUP_AGE_RECIPIENT_FILE:-}" ]; then
    age -R "$BACKUP_AGE_RECIPIENT_FILE" </dev/null >/dev/null 2>&1 || exit 1
  fi
'; then
  echo "Tarkista tietokannan omistaja ja oikeudet ($db_user), salausavain (32 tavua), Drive-tiedostojen lukuoikeudet ja mahdollinen age-vastaanottaja. Vanhaa konttia ei pysäytetty." >&2
  exit 1
fi

# Use the same image and mounts for backup and the new application. The
# backup command does not start the app or run migrations against the old DB.
backup() {
  local stage=$1
  shift
  docker run --rm --pull never --read-only --tmpfs /tmp:rw,noexec,nosuid,nodev \
    "${runtime_args[@]}" --entrypoint node "$image_id" scripts/backup.cjs \
    --trigger "$stage" --output-dir /usr/src/database/backups "$@"
}

if [[ -f "$DATABASE_DIR/taisto.sqlite" ]]; then
  old_version=unknown
  if [[ -n "$old_id" ]]; then
    old_version=$(docker exec "$old_id" node -p "require('./package.json').version" 2>/dev/null || echo unknown)
  fi
  echo 'Otetaan varmistus ennen päivitystä...'
  backup pre-update --app-version "$old_version" || die 'Varmistus epäonnistui. Päivitys keskeytettiin ennen kontin vaihtoa.'
fi

if [[ -n "$old_id" ]]; then
  previous="$CONTAINER_NAME-before-$(date -u +%Y%m%dT%H%M%SZ)"
  [[ "$(docker inspect --type=container --format '{{.Id}}' "$CONTAINER_NAME")" == "$old_id" ]] ||
    die 'Kontti vaihtui varmistuksen aikana. Päivitys keskeytettiin.'
  if grep -Fxq -- "$previous" <<< "$container_names"; then die "Kontti $previous on jo olemassa."; fi
  echo "Pysäytetään vanha kontti ja säilytetään se nimellä $previous."
  docker stop "$old_id"
  docker rename "$old_id" "$previous"
fi

echo 'Käynnistetään uusi kontti...'
# Do not auto-restart an older binary on an already migrated database.
new_id=$(docker run -d --pull never --name "$CONTAINER_NAME" -p "$HOST_PORT:80" \
  --restart unless-stopped "${runtime_args[@]}" "$image_id") ||
  die 'Käynnistys epäonnistui. Tarkista kontit ja käytä tarvittaessa päivitystä edeltävää varmistusta.'
ready=false
for attempt in {1..45}; do
  if docker exec "$new_id" node -e '
    fetch("http://127.0.0.1/auth/status", {redirect: "error", signal: AbortSignal.timeout(2000)})
      .then(async r => { if (!r.ok || (await r.json()).required !== true) process.exitCode = 1; })
      .catch(() => { process.exitCode = 1; });
  ' >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
[[ "$ready" == true ]] || die 'Uusi palvelu ei vastaa odotetusti. Jälkivarmistusta ei otettu. Tarkista kontin lokit.'
if [[ -n "$drive_key" ]]; then
  echo 'Otetaan varmistus päivityksen jälkeen...'
  backup post-update || die 'Palvelu käynnistyi, mutta jälkivarmistus epäonnistui. Tarkista varmistusasetukset ja aja varmistus uudelleen.'
fi

docker ps --filter "name=^/${CONTAINER_NAME}$"
