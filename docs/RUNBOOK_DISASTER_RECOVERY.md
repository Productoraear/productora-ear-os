# Runbook de Recuperación ante Desastre (DR) — EAR OS

> Última actualización: 2026-12-23 · Feature Freeze Nivel 5  
> Infraestructura objetivo: `productoraear.com` · VPS Hostinger `82.29.179.172` (Coolify) · PostgreSQL + Next.js 16 standalone (`ghcr.io/productoraear/productora-ear-os`)

---

## 0. Objetivos operativos (RPO / RTO) y regla 3-2-1

- **RPO objetivo:** ≤ 24 h (1 backup cifrado diario programado en cron).
- **RTO objetivo:** 30–60 min en servidor limpio.
- **Regla 3-2-1 obligatoria:**
  1. Base de datos viva en Coolify (PostgreSQL).
  2. Backup cifrado local en `/var/backups/ear-os/`.
  3. Copia externa fuera del VPS (object storage cifrado tipo S3/R2/B2 o descarga verificada a almacenamiento local cifrado).

> **PROHIBIDO** guardar `BACKUP_ENCRYPTION_KEY` en Git, `.env.production` o junto al archivo `.dump.enc`. Consérvala en un gestor de contraseñas (Bitwarden / 1Password) con copia impresa/offline de emergencia.

---

## 1. Generar y verificar backups cifrados

En el VPS/contenedor con `pg_dump`, `pg_restore` y `openssl`:

```bash
export DATABASE_URL="postgresql://USUARIO:CLAVE@HOST:5432/DB"
export BACKUP_ENCRYPTION_KEY_FILE="/root/.secrets/ear_os_backup.key"  # chmod 400
export BACKUP_DIR="/var/backups/ear-os"
export BACKUP_ENABLE_PRUNE="true"
export BACKUP_RETENTION_DAYS="14"

bash scripts/backup_pg_encrypted.sh
```

El script:
1. Hace streaming directo `pg_dump --format=custom` → `openssl enc -aes-256-cbc -pbkdf2 -iter 210000 -md sha256` (nunca escribe texto plano en disco).
2. Genera `ear-os-pg-<UTC>.dump.enc` y `ear-os-pg-<UTC>.dump.enc.sha256` con permisos `0600`.
3. Verifica el checksum SHA-256 y ejecuta descifrado en memoria + `pg_restore --list`.

---

## 2. Restaurar PostgreSQL desde un backup cifrado (servidor nuevo)

1. Provisiona una instancia PostgreSQL limpia (vacía) y obtén su URL (`TARGET_DATABASE_URL`, **sin** `?schema=public`).
2. Copia `ear-os-pg-<UTC>.dump.enc` y `ear-os-pg-<UTC>.dump.enc.sha256` al servidor.
3. Verifica integridad antes de tocar la base de datos:
   ```bash
   export BACKUP_ENCRYPTION_KEY="LA_CLAVE_DEL_GESTOR"
   bash scripts/backup_pg_encrypted.sh --verify-only /ruta/ear-os-pg-<UTC>.dump.enc
   ```
4. Restaura en streaming directo (sin dejar dump en texto plano en disco):
   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 210000 -md sha256 \
     -pass env:BACKUP_ENCRYPTION_KEY \
     -in /ruta/ear-os-pg-<UTC>.dump.enc \
     | pg_restore --clean --if-exists --no-owner --no-privileges \
       --dbname="$TARGET_DATABASE_URL"
   ```
5. Valida que el número de filas de tablas críticas cuadra (`ProviderFicha`, `VendorShadowProfile`, `AffiliateProfile`, `AffiliateClawbackLedger`, `AffiliatePayoutBatch`):
   ```bash
   psql "$TARGET_DATABASE_URL" -c "
     SELECT 'ProviderFicha' AS tabla, count(*) FROM \"ProviderFicha\"
     UNION ALL SELECT 'VendorShadowProfile', count(*) FROM \"VendorShadowProfile\"
     UNION ALL SELECT 'AffiliateProfile', count(*) FROM \"AffiliateProfile\"
     UNION ALL SELECT 'AffiliateClawbackLedger', count(*) FROM \"AffiliateClawbackLedger\"
     UNION ALL SELECT 'AffiliatePayoutBatch', count(*) FROM \"AffiliatePayoutBatch\";
   "
   ```

---

## 3. Verificar esquema Prisma e integridad SSOT

Una vez restaurada la BD y conectada `DATABASE_URL` en Coolify:

```bash
# Comprobar que no hay migraciones pendientes ni divergentes
node ./node_modules/prisma/build/index.js migrate status

# Si faltara alguna migración aditiva del commit desplegado:
node ./node_modules/prisma/build/index.js migrate deploy

# En el repo local de verificación:
npm run audit:ssot
```

Después lanza la sonda de producción desde tu equipo local:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\verify_prod_level5_all.ps1
```

Confirma `0` fallos antes de reabrir tráfico / campañas.

---

## 4. Rotación de secretos ante sospecha de compromiso

Orden estricto (invalidar primero en el proveedor externo, luego actualizar en Coolify/n8n, luego redeploy):

1. **PostgreSQL (`DATABASE_URL`):** cambiar contraseña del rol en el motor, actualizar `DATABASE_URL` en Coolify y reiniciar la app.
2. **Stripe (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`):** generar *restricted/secret key* nueva en Stripe Dashboard, revocar la antigua, actualizar endpoint webhook y `STRIPE_WEBHOOK_SECRET` en Coolify. Verificar `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` si aplica.
3. **LLM APIs (`GEMINI_API_KEY` / `GOOGLE_API_KEY`, `DEEPSEEK_API_KEY`, `OPENROUTER_API_KEY`):** crear nuevas claves con cuota/alerta, revocar las anteriores, actualizar en Coolify.
4. **Firma y automatización (`N8N_DISPATCH_SECRET`, `EAR_OS_API_URL`, secretos HMAC de afiliados/cookies):** rotar simultáneamente en Coolify y en el nodo correspondiente de n8n; verificar con `npm run probe:n8n-hmac`.
5. **WhatsApp / Meta / Telegram (`WHATSAPP_ACCESS_TOKEN`, `META_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `TELEGRAM_BOT_TOKEN`):** regenerar token en Meta Developers / BotFather y actualizar webhook en Meta Manager + Coolify.
6. **SSH del VPS (`82.29.179.172`):** retirar claves públicas obsoletas (`ssh-rsa`) en Hostinger hPanel y mantener únicamente `ssh-ed25519`.
7. **Backup key (`BACKUP_ENCRYPTION_KEY`):** generar nueva clave de 32+ bytes (`openssl rand -base64 36`), guardar en gestor de contraseñas y ejecutar un backup nuevo verificado (conservar la clave antigua hasta que caduquen los backups previos).
8. **GitHub Actions / GHCR:** rotar tokens/secrets en *Settings → Secrets and variables → Actions*.

---

## 5. Checklist de cuentas críticas y MFA

Marca y revisa trimestralmente:

- [ ] **GitHub** (repo `Productoraear/productora-ear-os`): 2FA por app/passkey activado + códigos de recuperación offline + Branch Protection en `main`.
- [ ] **Hostinger VPS (`82.29.179.172`)**: 2FA activado + solo claves `ssh-ed25519` + backups automáticos semanales del VPS.
- [ ] **Coolify (`:8000`)**: acceso protegido / 2FA si aplica + contraseña fuerte única + variables marcadas como secret.
- [ ] **Stripe**: 2FA activado + alertas de reembolsos/disputas + verificar cuándo cambiar de `pk_test_` a `pk_live_` en entorno de producción.
- [ ] **Dominio / DNS (`productoraear.com`)**: 2FA + *Registrar Lock* (bloqueo de transferencia) activado.
- [ ] **Google Cloud / Firebase / Search Console**: 2FA + restricción de *HTTP referrer* sobre `NEXT_PUBLIC_FIREBASE_API_KEY` + alertas de presupuesto.
- [ ] **Meta Business / WhatsApp Manager**: 2FA obligatorio en todos los administradores.
- [ ] **n8n**: autenticación activa + webhook secrets rotados + sin volcados en Git.
- [ ] **Gestor de contraseñas**: almacena `BACKUP_ENCRYPTION_KEY` y los códigos de recuperación offline de las cuentas anteriores.
