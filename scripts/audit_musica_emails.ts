import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../src/lib/prisma';

const ROOT = process.cwd();
const CSV_PATH = path.join(ROOT, 'reports', 'COLA_CAPTACION_MUSICA_PRIORIZADA.csv');
const PROVIDERS_DIR = path.join(ROOT, 'public', 'data', 'providers');
const MANIFEST_PATH = path.join(PROVIDERS_DIR, 'manifest.json');

const BLOCKED_EMAIL_RE =
  /(productoraear\.com|edwinagudelo|example\.com|test@|noreply@|no-reply@|donotreply@|placeholder|sin-email|null@|admin@localhost)/i;

function isValidEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) return null;
  if (BLOCKED_EMAIL_RE.test(trimmed)) return null;
  return trimmed;
}

function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

async function main() {
  const lines = fs.readFileSync(CSV_PATH, 'utf8').split(/\r?\n/).filter(Boolean);
  const header = parseCsvLine(lines[0]);
  const slugIdx = header.indexOf('slug');
  const slugs = lines.slice(1).map((l) => parseCsvLine(l)[slugIdx] ?? '').filter(Boolean);
  const slugSet = new Set(slugs);

  // 1) Data Lake
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const dlEmailBySlug = new Map<string, string>();
  for (const chunkName of manifest.musica?.chunks ?? []) {
    const chunkPath = path.join(PROVIDERS_DIR, chunkName);
    if (!fs.existsSync(chunkPath)) continue;
    const raw = JSON.parse(fs.readFileSync(chunkPath, 'utf8'));
    const list = Array.isArray(raw) ? raw : raw.providers ?? raw.items ?? [];
    for (const rec of list) {
      const slug = String(rec.slug ?? rec.id ?? '');
      if (!slugSet.has(slug)) continue;
      const candidates = [rec.email, rec.correo, rec.contact?.email];
      for (const c of candidates) {
        const valid = isValidEmail(c);
        if (valid) {
          dlEmailBySlug.set(slug, valid);
          break;
        }
      }
    }
  }

  // 2) PostgreSQL ProviderProfileField (solo lectura)
  const pgFields = await prisma.providerProfileField.findMany({
    where: {
      providerSlug: { in: slugs },
      OR: [
        { fieldKey: { contains: 'email', mode: 'insensitive' } },
        { fieldKey: { contains: 'correo', mode: 'insensitive' } },
      ],
    },
    select: { providerSlug: true, fieldKey: true, valueText: true },
  });

  const pgEmailBySlug = new Map<string, string>();
  for (const f of pgFields) {
    const valid = isValidEmail(f.valueText);
    if (valid && !pgEmailBySlug.has(f.providerSlug)) {
      pgEmailBySlug.set(f.providerSlug, valid);
    }
  }

  const combinedSlugs = new Set<string>([...dlEmailBySlug.keys(), ...pgEmailBySlug.keys()]);
  console.log(
    `MUSICA_EMAIL_AUDIT totalSlugs=${slugs.length} inDataLake=${dlEmailBySlug.size} inPostgres=${pgEmailBySlug.size} totalWithValidEmail=${combinedSlugs.size}`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
