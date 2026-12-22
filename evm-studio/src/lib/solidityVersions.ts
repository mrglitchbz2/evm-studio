export interface SolidityVersionInfo {
  version: string;
  branch: '0.9' | '0.8' | '0.7' | '0.6' | '0.5' | '0.4';
  label: string;
  defaultEvm: 'cancun' | 'shanghai' | 'paris' | 'london' | 'berlin' | 'istanbul' | 'petersburg' | 'constantinople';
  highlights: string;
  supportsViaIR: boolean;
  supportsCustomErrors: boolean;
  installedOffline?: boolean;
}

export const SOLIDITY_BRANCHES: Array<SolidityVersionInfo['branch']> = [
  '0.9',
  '0.8',
  '0.7',
  '0.6',
  '0.5',
  '0.4',
];

const MILESTONE_NOTES: Record<string, { tag?: string; highlights: string }> = {
  '0.9.0': { tag: 'Latest · Offline Active', highlights: 'Major breaking release; removes ABIEncoderV1, virtual modifiers & legacy EVMs' },
  '0.8.39': { tag: 'Final 0.8.x', highlights: 'Recursive struct copy fix & expanded size warnings' },
  '0.8.38': { highlights: 'Yul optimizer & function dispatcher improvements' },
  '0.8.34': { highlights: 'Storage & IR optimizer maintenance release' },
  '0.8.31': { highlights: 'Constant variables inside storage layout base slot expressions' },
  '0.8.30': { tag: 'Pectra', highlights: 'Pectra network upgrade alignment' },
  '0.8.29': { tag: 'Prague Default', highlights: 'Default EVM target shifted from cancun to prague' },
  '0.8.28': { highlights: 'Transient storage improvements' },
  '0.8.27': { highlights: 'Custom errors in require() via legacy pipeline' },
  '0.8.26': { highlights: 'require(cond, CustomError()) support' },
  '0.8.25': { highlights: 'MSTORE / MCOPY codegen optimizations' },
  '0.8.24': { tag: 'Cancun', highlights: 'TSTORE, TLOAD, MCOPY, BLOBHASH opcodes' },
  '0.8.20': { tag: 'Shanghai', highlights: 'PUSH0 opcode default target' },
  '0.8.19': { tag: 'Paris', highlights: 'User-defined value type operators' },
  '0.8.18': { highlights: 'block.prevrandao support' },
  '0.8.17': { highlights: 'Storage layout & optimizer fixes' },
  '0.8.15': { highlights: 'Inline assembly memory-safe annotation' },
  '0.8.13': { tag: 'Via-IR Stable', highlights: 'Yul IR pipeline production-ready' },
  '0.8.12': { highlights: 'string.concat() introduced' },
  '0.8.11': { highlights: 'abi.encodeCall() type-safe encoding' },
  '0.8.7': { tag: 'London', highlights: 'block.basefee opcode support' },
  '0.8.4': { tag: 'Berlin', highlights: 'Custom errors introduced' },
  '0.8.0': { highlights: 'Checked arithmetic by default' },
  '0.7.6': { tag: '0.7 LTS', highlights: 'Final stable 0.7.x release; calldata slice conversions' },
  '0.7.5': { highlights: 'ABI coder v2 default option' },
  '0.7.0': { highlights: '0.7.x breaking release; stricter visibility' },
  '0.6.12': { tag: '0.6 LTS', highlights: 'Final stable 0.6.x release; @inheritdoc NatSpec' },
  '0.6.6': { highlights: 'Uniswap v2 periphery era release' },
  '0.6.0': { highlights: 'receive(), fallback(), try/catch introduced' },
  '0.5.17': { tag: '0.5 LTS', highlights: 'Final stable 0.5.x release' },
  '0.5.16': { highlights: 'Uniswap v2 core era release' },
  '0.5.0': { highlights: 'Strict calldata/memory data location rules' },
  '0.4.26': { tag: '0.4 LTS', highlights: 'Final stable 0.4.x release' },
  '0.4.24': { highlights: 'constructor() keyword syntax introduced' },
  '0.4.18': { highlights: 'Legacy ERC-20 era release' },
  '0.4.0': { highlights: 'Initial 0.4.x release; pragma directive added' },
};

function getAutoEvmForVersion(
  majorMinor: string,
  patch: number,
): SolidityVersionInfo['defaultEvm'] {
  if (majorMinor === '0.9') return 'cancun';
  if (majorMinor === '0.8') {
    if (patch >= 24) return 'cancun';
    if (patch >= 20) return 'shanghai';
    if (patch >= 18) return 'paris';
    if (patch >= 7) return 'london';
    if (patch >= 4) return 'berlin';
    return 'istanbul';
  }
  if (majorMinor === '0.7' || majorMinor === '0.6') return 'istanbul';
  if (majorMinor === '0.5') return 'petersburg';
  return 'constantinople'; // solc 0.9.0 drops pre-constantinople targets
}

function buildBranchVersions(
  branch: SolidityVersionInfo['branch'],
  maxPatch: number,
): SolidityVersionInfo[] {
  const majorMinor = branch;
  const list: SolidityVersionInfo[] = [];
  for (let patch = maxPatch; patch >= 0; patch--) {
    const version = `${majorMinor}.${patch}`;
    const meta = MILESTONE_NOTES[version];
    const supportsViaIR = branch === '0.9' || (branch === '0.8' && patch >= 13);
    const supportsCustomErrors = branch === '0.9' || (branch === '0.8' && patch >= 4);
    list.push({
      version,
      branch,
      label: meta?.tag ? `${version} (${meta.tag})` : version,
      defaultEvm: getAutoEvmForVersion(majorMinor, patch),
      highlights:
        meta?.highlights ??
        (branch === '0.8'
          ? `Solidity 0.8.x compiler release`
          : branch === '0.7'
            ? `Legacy Solidity 0.7.x release`
            : branch === '0.6'
              ? `Legacy Solidity 0.6.x release`
              : branch === '0.5'
                ? `Legacy Solidity 0.5.x release`
                : `Legacy Solidity 0.4.x release`),
      supportsViaIR,
      supportsCustomErrors,
      installedOffline: version === '0.9.0',
    });
  }
  return list;
}

// Complete official release matrix: 0.9.0 + 0.8.0..0.8.39 + 0.7.0..0.7.6 + 0.6.0..0.6.12 + 0.5.0..0.5.17 + 0.4.0..0.4.26 = 106 releases
export const SOLIDITY_VERSIONS: SolidityVersionInfo[] = [
  ...buildBranchVersions('0.9', 0),
  ...buildBranchVersions('0.8', 39),
  ...buildBranchVersions('0.7', 6),
  ...buildBranchVersions('0.6', 12),
  ...buildBranchVersions('0.5', 17),
  ...buildBranchVersions('0.4', 26),
];

export const EVM_VERSIONS = [
  'cancun',
  'shanghai',
  'paris',
  'london',
  'berlin',
  'istanbul',
  'petersburg',
  'constantinople',
] as const;

export function resolveAutoEvmVersion(version: string): SolidityVersionInfo['defaultEvm'] {
  const match = SOLIDITY_VERSIONS.find((v) => v.version === version);
  return match ? match.defaultEvm : 'cancun';
}

export function detectPragmaVersion(source: string): string | null {
  const m = source.match(/pragma\s+solidity\s+(?:\^|>=?|<=?|=)?\s*(\d+\.\d+\.\d+)/);
  return m ? m[1] : null;
}
