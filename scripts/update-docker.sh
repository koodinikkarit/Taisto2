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
if [[ "$DATABASE_DIR" != /* || "$DATABASE_DIR" == *,* || "$DATABASE_DIR" == / ]]; then
  echo "TAISTO_DATABASE_DIR: anna tietokantahakemiston absoluuttinen polku ilman pilkkua." >&2
  exit 1
fi

# Inspect names only: never copy credentials from the previous container.
existing_env=""
container_names=$(docker container ls --all --format '{{.Names}}')
if grep -Fxq -- "$CONTAINER_NAME" <<< "$container_names"; then
  existing_env=$(docker inspect --type=container --format '{{range .Config.Env}}{{println (index (split . "=") 0)}}{{end}}' "$CONTAINER_NAME")
fi
secret_args=()
if [[ -n "${TAISTO_SECRET_KEY_FILE:-}" ]]; then
  if [[ "$TAISTO_SECRET_KEY_FILE" != /* || "$TAISTO_SECRET_KEY_FILE" == *,* || ! -f "$TAISTO_SECRET_KEY_FILE" || ! -r "$TAISTO_SECRET_KEY_FILE" ]]; then
    echo "TAISTO_SECRET_KEY_FILE: anna luettavan 32-tavuisen avaintiedoston absoluuttinen polku ilman pilkkua." >&2
    exit 1
  fi
  secret_args+=(--mount "type=bind,source=$TAISTO_SECRET_KEY_FILE,target=/run/secrets/taisto-secrets.key,readonly" -e TAISTO_SECRET_KEY_FILE=/run/secrets/taisto-secrets.key)
elif grep -Fxq TAISTO_SECRET_KEY_FILE <<< "$existing_env"; then
  echo "Nykyinen kontti käyttää ulkoista salausavainta. Aseta TAISTO_SECRET_KEY_FILE ennen päivitystä. Konttia ei pysäytetty." >&2
  exit 1
fi

oauth_target=/run/secrets/drive-oauth.json
age_target=/run/secrets/drive-age-recipient.txt
# A password-only upgrade may reuse this script's read-only age mounts.
# Only return a host path if both the environment and destination agree.
existing_drive_mount() {
  docker inspect --type=container --format \
    "{{range .Config.Env}}{{if eq . \"$1=$2\"}}{{range $.Mounts}}{{if and (eq .Type \"bind\") (eq .Destination \"$2\") (not .RW)}}{{println .Source}}{{end}}{{end}}{{end}}{{end}}" \
    "$CONTAINER_NAME"
}
if [[ -z "${BACKUP_OAUTH_FILE:-}${BACKUP_KEY_FILE:-}${BACKUP_AGE_RECIPIENT_FILE:-}" ]] &&
   grep -Fxq BACKUP_AGE_RECIPIENT_FILE <<< "$existing_env" &&
   ! grep -Fxq BACKUP_KEY_FILE <<< "$existing_env"; then
  BACKUP_OAUTH_FILE=$(existing_drive_mount BACKUP_OAUTH_FILE "$oauth_target")
  BACKUP_AGE_RECIPIENT_FILE=$(existing_drive_mount BACKUP_AGE_RECIPIENT_FILE "$age_target")
fi

if [[ -n "${BACKUP_KEY_FILE:-}" && -n "${BACKUP_AGE_RECIPIENT_FILE:-}" ]]; then
  echo "Valitse vain yksi: BACKUP_AGE_RECIPIENT_FILE tai BACKUP_KEY_FILE." >&2
  exit 1
fi
drive_key=${BACKUP_AGE_RECIPIENT_FILE:-${BACKUP_KEY_FILE:-}}
if [[ -n "${BACKUP_OAUTH_FILE:-}" || -n "$drive_key" ]]; then
  for file in "${BACKUP_OAUTH_FILE:-}" "$drive_key"; do
    if [[ "$file" != /* || "$file" == *,* || "$file" == *$'\n'* || ! -f "$file" || ! -r "$file" ]]; then
      echo "Aseta BACKUP_OAUTH_FILE ja joko BACKUP_AGE_RECIPIENT_FILE tai BACKUP_KEY_FILE luettavien tiedostojen absoluuttisiksi poluiksi (ei pilkkua)." >&2
      exit 1
    fi
  done
  if [[ "$drive_key" -ef "${TAISTO_SECRET_KEY_FILE:-$DATABASE_DIR/taisto-secrets.key}" ]]; then
    echo "Taiston salausavaimen ja Drive-varmistusavaimen pitää olla eri tiedostoissa." >&2
    exit 1
  fi
  secret_args+=(--mount "type=bind,source=$BACKUP_OAUTH_FILE,target=$oauth_target,readonly" -e "BACKUP_OAUTH_FILE=$oauth_target")
  if [[ -n "${BACKUP_AGE_RECIPIENT_FILE:-}" ]]; then
    # Never mount an age identity. Check the recipient checksum with age below.
    if ! LC_ALL=C awk '{ sub(/\r$/, ""); if (length != 62 || !/^age1[023456789acdefghjklmnpqrstuvwxyz]+$/) exit 1 } END { if (NR != 1) exit 1 }' "$drive_key"; then
      echo "BACKUP_AGE_RECIPIENT_FILE: anna yksi julkinen age1-avain, ei yksityistä avainta." >&2
      exit 1
    fi
    secret_args+=(--mount "type=bind,source=$drive_key,target=$age_target,readonly" -e "BACKUP_AGE_RECIPIENT_FILE=$age_target")
  else
    secret_args+=(--mount "type=bind,source=$drive_key,target=/run/secrets/drive-backup.key,readonly" -e BACKUP_KEY_FILE=/run/secrets/drive-backup.key)
  fi
elif grep -Exq 'BACKUP_(OAUTH|KEY|AGE_RECIPIENT)_FILE' <<< "$existing_env"; then
  echo "Drive-varmistuksen liitoksia ei voitu säilyttää. Aseta BACKUP_OAUTH_FILE ja salausavaimen polku. Konttia ei pysäytetty." >&2
  exit 1
fi

mkdir -p -m 0700 -- "$DATABASE_DIR"
db_user=$(stat -Lc '%u:%g' -- "$DATABASE_DIR")
if [[ ! "$db_user" =~ ^[1-9][0-9]*:[1-9][0-9]*$ ]]; then
  echo "Tietokantahakemiston omistaja tai ryhmä on root. Määritä hakemistolle Taiston oma käyttäjä ja ryhmä ennen päivitystä." >&2
  exit 1
fi
runtime_args=(
  --user "$db_user" --security-opt=no-new-privileges
  --mount "type=bind,source=$DATABASE_DIR,target=/usr/src/database"
  "${secret_args[@]}"
)

echo "Ladataan image $IMAGE..."
docker pull "$IMAGE"

# Check actual bind-mount permissions under the future runtime UID, without
# opening SQLite, modifying files or starting a second instance of Taisto.
if ! docker run --rm --network none --read-only "${runtime_args[@]}" --entrypoint sh "$IMAGE" -ec '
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
  if [ ! -e taisto.sqlite ] && [ -e database.json ]; then
    test -f database.json && test -r database.json || exit 1
  fi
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
  if [ -n "${BACKUP_AGE_RECIPIENT_FILE:-}" ]; then
    age -R "$BACKUP_AGE_RECIPIENT_FILE" </dev/null >/dev/null 2>&1 || exit 1
  fi
'; then
  echo "Tarkista tietokannan omistaja ja oikeudet ($db_user), salausavain (32 tavua), Drive-tiedostojen lukuoikeudet ja mahdollinen age-vastaanottaja. Vanhaa konttia ei pysäytetty." >&2
  exit 1
fi

echo "Pysaytetaan vanha kontti..."
docker stop "$CONTAINER_NAME" 2>/dev/null || true
docker rm "$CONTAINER_NAME" 2>/dev/null || true

echo "Kaynnistetaan uusi kontti..."
docker run -d \
  --name "$CONTAINER_NAME" \
  -p "$HOST_PORT:80" \
  -e TAISTO_PASSWORD \
  -e TAISTO_AUDIT_RETENTION_DAYS="$AUDIT_RETENTION_DAYS" \
  --restart unless-stopped \
  "${runtime_args[@]}" \
  "$IMAGE"

echo "Kontin tila:"
docker ps --filter "name=^/${CONTAINER_NAME}$"

echo "Viimeisimmat lokirivit:"
docker logs --tail 30 "$CONTAINER_NAME"
