#!/usr/bin/env bash
# Drive the real updater with a shell stub: never contact Docker or use a real database.
set -euo pipefail
script="$(cd "$(dirname "$0")"/.. && pwd)/scripts/update-docker.sh"
work=$(mktemp -d)
trap 'rm -f -- "$work/taisto.sqlite" "$work/database.json" "$work/aes" "$work/age" "$work/oauth" "$work/trace" "$work/log"; rmdir -- "$work"' EXIT
touch "$work/taisto.sqlite" "$work/oauth" "$work/aes"
printf 'age1%058d\n' 0 > "$work/age"
unset TAISTO_USER TAISTO_SECRET_KEY_FILE TAISTO_HOST_PORT TAISTO_AUDIT_RETENTION_DAYS
unset BACKUP_OAUTH_FILE BACKUP_AGE_RECIPIENT_FILE BACKUP_KEY_FILE
export TAISTO_PASSWORD=stub-password TAISTO_DATABASE_DIR="$work" TAISTO_CONTAINER_NAME=taisto TAISTO_IMAGE=fake:latest

# Simulate a non-root DB mount on any CI host, including Windows Git Bash.
stat() { echo 1001:1001; }
flock() { return 0; }
sleep() { return 0; }
record() { echo "$1" >> "$work/trace"; }
docker() {
  local args=" $* "
  [[ "$args" != *stub-password* ]] || exit 70
  case "$1" in
    container) if [[ "$scenario" != new ]]; then echo taisto; fi ;;
    inspect)
      case "$args" in
        *'{{.Id}}'*) echo old ;;
        *'80/tcp'*) echo "127.0.0.1 1444" ;;
        *TAISTO_AUDIT_RETENTION_DAYS*) echo TAISTO_AUDIT_RETENTION_DAYS=0 ;;
        *TAISTO_USER*) echo TAISTO_USER=operator ;;
        *TAISTO_DATABASE_PATH*) if [[ "$scenario" == custom-db ]]; then echo TAISTO_DATABASE_PATH=/another.sqlite; fi ;;
        *TAISTO_SECRET_KEY_FILE*|*BACKUP_KEY_FILE*) ;;
        *BACKUP_OAUTH_FILE*) if [[ "$scenario" != local ]]; then echo BACKUP_OAUTH_FILE=/run/secrets/drive-oauth.json; fi ;;
        *BACKUP_AGE_RECIPIENT_FILE*)
          if [[ "$scenario" == inspect-failure ]]; then return 1; fi
          if [[ "$scenario" != local ]]; then echo BACKUP_AGE_RECIPIENT_FILE=/run/secrets/drive-age-recipient.txt; fi ;;
        *drive-age-recipient.txt*) echo "$work/age" ;;
        *drive-oauth.json*) if [[ "$scenario" != missing-mount ]]; then echo "$work/oauth"; fi ;;
        *'/usr/src/database'*) if [[ "$scenario" == different-db ]]; then echo /different-db; else echo "$work"; fi ;;
        *) exit 71 ;;
      esac ;;
    image) echo sha256:test ;;
    pull|ps) ;;
    stop|rename) [[ "$2" == old ]] || exit 72; record "$1" ;;
    exec)
      if [[ "$2" == old ]]; then echo 0.1.41; return; fi
      [[ "$2" == new-id && "$args" == *'/auth/status'* ]] || exit 73
      if [[ "$scenario" == offline ]]; then return 1; fi
      record ready ;;
    run)
      [[ "$args" == *"source=$work,target=/usr/src/database"* && "$args" == *' sha256:test '* ]] || exit 74
      [[ "$args" == *' -e TAISTO_PASSWORD '* ]] || exit 75
      if [[ "$scenario" == local ]]; then
        [[ "$args" == *'BACKUP_KEY_FILE='* && "$args" != *'BACKUP_OAUTH_FILE='* ]] || exit 76
      elif [[ "$scenario" != new ]]; then
        [[ "$args" == *"source=$work/age,target=/run/secrets/drive-age-recipient.txt,readonly"* &&
           "$args" == *"source=$work/oauth,target=/run/secrets/drive-oauth.json,readonly"* ]] || exit 77
      fi
      if [[ "$args" == *' --entrypoint sh '* ]]; then record preflight
      elif [[ "$args" == *' scripts/backup.cjs '* ]]; then
        [[ "$args" == *' --output-dir /usr/src/database/backups '* ]] || exit 78
        if [[ "$args" == *' --trigger pre-update '* ]]; then
          [[ "$args" == *' --app-version 0.1.41 '* ]] || exit 79
          record pre
          if [[ "$scenario" == fail-pre ]]; then return 1; fi
        else
          [[ "$args" == *' --trigger post-update '* ]] || exit 80
          record post
          if [[ "$scenario" == fail-post ]]; then return 1; fi
        fi
      else
        if [[ "$scenario" != new ]]; then
          [[ "$args" == *' -p 127.0.0.1:1444:80 '* && "$TAISTO_AUDIT_RETENTION_DAYS" == 0 && "$TAISTO_USER" == operator ]] || exit 81
        fi
        record start
        echo new-id
      fi ;;
    *) exit 82 ;;
  esac
}
check() {
  local scenario=$1 expected=$2 events=$3 code
  : > "$work/trace"
  set +e
  ( source "$script" ) > "$work/log" 2>&1
  code=$?
  set -e
  if [[ "$code" != "$expected" || "$(paste -sd, "$work/trace")" != "$events" ]]; then
    echo "$scenario: unexpected code $code or event order" >&2
    cat "$work/trace" "$work/log" >&2
    exit 1
  fi
}
check ok 0 preflight,pre,stop,rename,start,ready,post
check fail-pre 1 preflight,pre
check fail-post 1 preflight,pre,stop,rename,start,ready,post
check offline 1 preflight,pre,stop,rename,start
check different-db 1 ""
check custom-db 1 ""
check inspect-failure 1 ""
check missing-mount 1 ""
check local 1 ""
BACKUP_KEY_FILE="$work/aes" check local 0 preflight,pre,stop,rename,start,ready,post
mv -- "$work/taisto.sqlite" "$work/database.json"
check new 1 ""
rm -- "$work/database.json"
check new 0 preflight,start,ready
BACKUP_KEY_FILE="$work/aes" check new 0 preflight,start,ready,post
echo "Docker updater safety and backup order passed"
