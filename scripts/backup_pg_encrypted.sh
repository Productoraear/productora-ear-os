#!/usr/bin/env bash
# ==============================================================================
# EAR OS — Backup cifrado y verificable de PostgreSQL (AES-256-CBC + PBKDF2)
# Uso:
#   Crear backup:
#     DATABASE_URL="postgresql://..." BACKUP_ENCRYPTION_KEY="..." \
#       bash scripts/backup_pg_encrypted.sh
#   Alternativa segura con archivo de clave (permisos 0400/0600):
#     DATABASE_URL="postgresql://..." BACKUP_ENCRYPTION_KEY_FILE="/run/secrets/pg_backup.key" \
#       bash scripts/backup_pg_encrypted.sh
#   Solo verificar un archivo existente:
#     BACKUP_ENCRYPTION_KEY="..." bash scripts/backup_pg_encrypted.sh --verify-only /ruta/al/archivo.dump.enc
#
# Invariantes:
# - JAMÁS guarda la clave en el repositorio ni en argumentos de línea de comandos (`ps aux`).
# - JAMÁS escribe un volcado en texto plano en disco (streaming directo pg_dump -> openssl).
# - Elimina parámetros `?schema=...` no compatibles con libpq / pg_dump.
# - Verifica hash SHA-256 y estructura interna del dump (`pg_restore --list`) al finalizar.
# ==============================================================================
set -euo pipefail
umask 077

PBKDF2_ITERATIONS=210000
BACKUP_DIR="${BACKUP_DIR:-/var/backups/ear-os}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
BACKUP_ENABLE_PRUNE="${BACKUP_ENABLE_PRUNE:-false}"

fail() {
  echo "[ERROR] $1" >&2
  exit 1
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || fail "Falta el binario obligatorio: $1"
}

load_encryption_key() {
  if [[ -n "${BACKUP_ENCRYPTION_KEY_FILE:-}" ]]; then
    [[ -r "$BACKUP_ENCRYPTION_KEY_FILE" ]] || fail "No se puede leer BACKUP_ENCRYPTION_KEY_FILE: $BACKUP_ENCRYPTION_KEY_FILE"
    BACKUP_ENCRYPTION_KEY="$(tr -d '\r\n' < "$BACKUP_ENCRYPTION_KEY_FILE")"
    export BACKUP_ENCRYPTION_KEY
  fi
  if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
    fail "Falta BACKUP_ENCRYPTION_KEY o BACKUP_ENCRYPTION_KEY_FILE (fail-closed)."
  fi
  if (( ${#BACKUP_ENCRYPTION_KEY} < 16 )); then
    fail "BACKUP_ENCRYPTION_KEY debe tener al menos 16 caracteres (ideal >= 32 aleatorios)."
  fi
  export BACKUP_ENCRYPTION_KEY
}

strip_prisma_schema_param() {
  local raw="$1"
  local base="${raw%%\?*}"
  if [[ "$raw" == "$base" ]]; then
    echo "$raw"
    return
  fi
  local query="${raw#*\?}"
  local cleaned=""
  local IFS='&'
  for part in $query; do
    case "$part" in
      schema=*) continue ;;
      "") continue ;;
      *)
        if [[ -z "$cleaned" ]]; then
          cleaned="$part"
        else
          cleaned="${cleaned}&${part}"
        fi
        ;;
    esac
  done
  if [[ -n "$cleaned" ]]; then
    echo "${base}?${cleaned}"
  else
    echo "$base"
  fi
}

verify_encrypted_backup() {
  local enc_file="$1"
  local sha_file="${enc_file}.sha256"

  [[ -f "$enc_file" ]] || fail "No existe el archivo cifrado: $enc_file"
  [[ -s "$enc_file" ]] || fail "El archivo cifrado está vacío: $enc_file"
  [[ -f "$sha_file" ]] || fail "Falta el manifiesto SHA-256: $sha_file"

  echo "[CHECK] Verificando checksum SHA-256..."
  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$(dirname "$enc_file")" && sha256sum -c "$(basename "$sha_file")")
  else
    require_cmd shasum
    (cd "$(dirname "$enc_file")" && shasum -a 256 -c "$(basename "$sha_file")")
  fi

  echo "[CHECK] Verificando descifrado en memoria + índice TOC (pg_restore --list)..."
  openssl enc -d -aes-256-cbc -pbkdf2 -iter "$PBKDF2_ITERATIONS" -md sha256 \
    -pass env:BACKUP_ENCRYPTION_KEY \
    -in "$enc_file" \
    | pg_restore --list >/dev/null

  echo "[PASS] Integridad verificada: $enc_file"
}

main() {
  require_cmd openssl
  require_cmd pg_restore
  load_encryption_key

  if [[ "${1:-}" == "--verify-only" ]]; then
    [[ -n "${2:-}" ]] || fail "Uso: $0 --verify-only <archivo.dump.enc>"
    verify_encrypted_backup "$2"
    exit 0
  fi

  require_cmd pg_dump
  [[ -n "${DATABASE_URL:-}" ]] || fail "Falta DATABASE_URL (fail-closed)."

  local pg_url
  pg_url="$(strip_prisma_schema_param "$DATABASE_URL")"

  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"

  local ts
  ts="$(date -u +%Y%m%dT%H%M%SZ)"
  local out_file="${BACKUP_DIR}/ear-os-pg-${ts}.dump.enc"
  local sha_file="${out_file}.sha256"

  echo "[INFO] Generando backup cifrado (streaming directo, sin texto plano en disco)..."
  pg_dump --format=custom --no-owner --no-privileges --compress=9 "$pg_url" \
    | openssl enc -aes-256-cbc -salt -pbkdf2 -iter "$PBKDF2_ITERATIONS" -md sha256 \
      -pass env:BACKUP_ENCRYPTION_KEY \
      -out "$out_file"

  chmod 600 "$out_file"

  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$BACKUP_DIR" && sha256sum "$(basename "$out_file")" > "$(basename "$sha_file")")
  else
    require_cmd shasum
    (cd "$BACKUP_DIR" && shasum -a 256 "$(basename "$out_file")" > "$(basename "$sha_file")")
  fi
  chmod 600 "$sha_file"

  verify_encrypted_backup "$out_file"

  local size_bytes
  size_bytes="$(wc -c < "$out_file" | tr -d ' ')"
  echo "[PASS] Backup cifrado completado: ${out_file} (${size_bytes} bytes)"
  echo "[INFO] Siguiente paso recomendado (regla 3-2-1): copiar ${out_file} y ${sha_file} fuera del VPS (ej. S3/B2/R2/equipo cifrado)."

  if [[ "$BACKUP_ENABLE_PRUNE" == "true" ]]; then
    echo "[INFO] Limpiando backups locales con antigüedad > ${BACKUP_RETENTION_DAYS} días..."
    find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'ear-os-pg-*.dump.enc' -o -name 'ear-os-pg-*.dump.enc.sha256' \) \
      -mtime "+${BACKUP_RETENTION_DAYS}" -delete
  fi
}

main "$@"
