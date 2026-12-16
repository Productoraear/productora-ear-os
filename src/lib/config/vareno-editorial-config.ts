import fs from 'node:fs';
import path from 'node:path';
import {
  HERO_VARIANTS,
  VarenoEditorialConfigSchema,
  type VarenoEditorialConfig,
} from './vareno-editorial-constants';

export { HERO_VARIANTS, VarenoEditorialConfigSchema, type VarenoEditorialConfig };

const CONFIG_PATH = path.join(process.cwd(), 'data', 'vareno-editorial-config.json');

const DEFAULT_CONFIG: VarenoEditorialConfig = {
  heroVariant: 'A',
  defaultTheme: 'dark',
  monogramText: 'EAR',
};

let memoryFallback: VarenoEditorialConfig = { ...DEFAULT_CONFIG };

export function getVarenoEditorialConfig(): VarenoEditorialConfig {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
      const parsed = VarenoEditorialConfigSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        memoryFallback = parsed.data;
        return parsed.data;
      }
    }
  } catch {
    // Fallback to memory config cleanly
  }
  return memoryFallback;
}

export function saveVarenoEditorialConfig(
  patch: Partial<VarenoEditorialConfig>
): VarenoEditorialConfig {
  const current = getVarenoEditorialConfig();
  const next = VarenoEditorialConfigSchema.parse({
    ...current,
    ...patch,
  });
  memoryFallback = next;
  try {
    const dir = path.dirname(CONFIG_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // Read-only FS fallback remains in memoryFallback
  }
  return next;
}
