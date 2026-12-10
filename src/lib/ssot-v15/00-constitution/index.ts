/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS v15 · 00-CONSTITUTION · ÍNDICE DEL SELLO (SSOT v15)
 * ════════════════════════════════════════════════════════════════════════════
 * Punto único de importación de la constitución v15:
 *
 *   import { EAR_OS_SSOT_V15, SSOT_KEY_SEAL_GROUP } from '@/lib/ssot-v15/00-constitution';
 *
 * Frontera de autoridad:
 *   · `EAR_OS_SSOT_V15.MUST` / `.SHOULD` → Sello A · CEO
 *   · `EAR_OS_SSOT_V15.MAY`              → Sello B · Arquitecto
 * ════════════════════════════════════════════════════════════════════════════
 */

export {
    EAR_OS_SSOT_V15,
    SEATING_PLANNER_LICENSE_EUR,
    SSOT_V15_GROUPS,
    formatEurCopy,
    formatSplitCopy,
    formatSplLimitCopy,
    formatWattsPerPaxCopy,
    keysOfGroup,
    type EarOsSsotV15,
    type SsotAuthority,
    type SsotV15Group,
} from '@/lib/ssot-v15/00-constitution/ear-os-ssot-v15';

export {
    SSOT_CONTRACT_GROUP,
    SSOT_CONTRACT_TOP_LEVEL_KEYS,
    SSOT_KEY_SEAL_GROUP,
    SSOT_MAY_KEYS,
    SSOT_MUST_KEYS,
    SSOT_SEAL_SELLO,
    SSOT_SHOULD_KEYS,
    computeSealCoveragePct,
    findMisplacedContractKeys,
    findPhantomSsotKeys,
    findUnclassifiedContractKeys,
    findUnclassifiedSsotKeys,
    findUnprojectedSsotKeys,
    listContractKeys,
    listSelloACeoKeys,
    listSsotV15Keys,
    listSsotV15KeysFromContract,
    type SsotSealGroup,
    type SsotSello,
} from '@/lib/ssot-v15/00-constitution/seal.classification';
