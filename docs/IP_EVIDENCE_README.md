# Evidencia de Propiedad Intelectual — EAR OS

> **Aviso:** en la UE y España el software se protege principalmente mediante **derechos de autor** (no patentes de software puro). Un snapshot limpio + hash `SHA-256` con sello de tiempo acredita **autoría y fecha de creación** ante conflictos o auditorías de inversión/M&A.

---

## 1. Generar el snapshot limpio

Ejecuta desde la raíz del repositorio (`D:\EAR_OS_V2\EAR_OS_V2`):

```powershell
node scripts/generate_ip_snapshot.mjs
```

Salida en `dist-ip/` (carpeta ignorada por `.gitignore`, nunca se sube a Git):

- `ear-os-ip-snapshot-<shortSha>.tar.gz` — código fuente trackeado en `HEAD`, excluyendo estrictamente `.env*`, `node_modules`, `.next`, `.git`, `dist-ip`, claves (`*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, `id_ed25519*`), `credentials.json`, `token.json` y `*.log`.
- `ear-os-ip-snapshot-<shortSha>.manifest.json` — commit `HEAD`, fecha UTC del commit y generación, conteo exacto de archivos, `forbiddenMatches: 0`, `archiveSha256`, `tarSha256` y `filesTreeSha256`.
- `ear-os-ip-snapshot-<shortSha>.sha256` — checksums estándar para verificación independiente.

---

## 2. Verificar el hash localmente

En PowerShell 5.1:

```powershell
Get-FileHash dist-ip\ear-os-ip-snapshot-*.tar.gz -Algorithm SHA256
```

En Linux / macOS:

```bash
cd dist-ip && sha256sum -c ear-os-ip-snapshot-*.sha256
```

---

## 3. Dónde depositar la evidencia

1. **Safe Creative** (`https://www.safecreative.org/`):
   - Registrar obra como *Software / Código fuente*.
   - Subir el `.tar.gz` y/o declarar `archiveSha256` y `filesTreeSha256` del manifiesto.
   - Guardar el certificado PDF emitido con sello de tiempo cualificado fuera del VPS.
2. **Registro de la Propiedad Intelectual (España)**:
   - Trámite con certificado digital FNMT / Cl@ve ante el Registro Territorial competente (ej. Toledo / Madrid).
   - Adjuntar memoria descriptiva breve (arquitectura y funcionalidades) + soporte/hash según los requisitos vigentes de la oficina.

---

## 4. Cadencia recomendada y otras capas legales

- **Cadencia:** en cada release mayor (ej. `v1.0`, cierre de trimestre) o antes de enseñar el repositorio a socios/inversores.
- **No confundir con marca:** el nombre comercial **Productora EAR** (y **VIMUME** si procede) se protege aparte en la **OEPM** (España) o **EUIPO** (UE).
- **Colaboradores/freelancers:** cualquier persona externa que escriba código debe firmar previamente un contrato de **cesión expresa de derechos de propiedad intelectual** y **NDA**.
