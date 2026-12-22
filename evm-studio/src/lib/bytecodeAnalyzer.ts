export interface DisassembledInstruction {
  pc: number;
  opcode: string;
  byteHex: string;
  operand?: string;
}

export interface RiskyOpcodeHit {
  opcode: string;
  count: number;
  severity: 'Critical' | 'High' | 'Medium' | 'Info';
  reason: string;
}

export interface BytecodeAnalysis {
  creationBytes: number;
  runtimeBytes: number;
  constructorOverheadBytes: number;
  eip170Pct: number; // max 24,576 bytes runtime
  eip3860Pct: number; // max 49,152 bytes initcode
  overEip170: boolean;
  overEip3860: boolean;
  cborTrailerHex: string | null;
  cborDetected: boolean;
  metadataHint: string;
  totalInstructions: number;
  disassembly: DisassembledInstruction[];
  histogram: Array<{ opcode: string; count: number }>;
  riskyOpcodes: RiskyOpcodeHit[];
  storageOps: number;
  externalCallOps: number;
  jumpOps: number;
  pushOps: number;
  logOps: number;
}

const OPCODES: Record<number, string> = {
  0x00: 'STOP', 0x01: 'ADD', 0x02: 'MUL', 0x03: 'SUB', 0x04: 'DIV', 0x05: 'SDIV',
  0x06: 'MOD', 0x07: 'SMOD', 0x08: 'ADDMOD', 0x09: 'MULMOD', 0x0a: 'EXP', 0x0b: 'SIGNEXTEND',
  0x10: 'LT', 0x11: 'GT', 0x12: 'SLT', 0x13: 'SGT', 0x14: 'EQ', 0x15: 'ISZERO',
  0x16: 'AND', 0x17: 'OR', 0x18: 'XOR', 0x19: 'NOT', 0x1a: 'BYTE', 0x1b: 'SHL', 0x1c: 'SHR', 0x1d: 'SAR',
  0x20: 'KECCAK256',
  0x30: 'ADDRESS', 0x31: 'BALANCE', 0x32: 'ORIGIN', 0x33: 'CALLER', 0x34: 'CALLVALUE',
  0x35: 'CALLDATALOAD', 0x36: 'CALLDATASIZE', 0x37: 'CALLDATACOPY', 0x38: 'CODESIZE',
  0x39: 'CODECOPY', 0x3a: 'GASPRICE', 0x3b: 'EXTCODESIZE', 0x3c: 'EXTCODECOPY',
  0x3d: 'RETURNDATASIZE', 0x3e: 'RETURNDATACOPY', 0x3f: 'EXTCODEHASH',
  0x40: 'BLOCKHASH', 0x41: 'COINBASE', 0x42: 'TIMESTAMP', 0x43: 'NUMBER',
  0x44: 'PREVRANDAO', 0x45: 'GASLIMIT', 0x46: 'CHAINID', 0x47: 'SELFBALANCE', 0x48: 'BASEFEE',
  0x50: 'POP', 0x51: 'MLOAD', 0x52: 'MSTORE', 0x53: 'MSTORE8', 0x54: 'SLOAD', 0x55: 'SSTORE',
  0x56: 'JUMP', 0x57: 'JUMPI', 0x58: 'PC', 0x59: 'MSIZE', 0x5a: 'GAS', 0x5b: 'JUMPDEST',
  0x5c: 'TLOAD', 0x5d: 'TSTORE', 0x5e: 'MCOPY', 0x5f: 'PUSH0',
  0xa0: 'LOG0', 0xa1: 'LOG1', 0xa2: 'LOG2', 0xa3: 'LOG3', 0xa4: 'LOG4',
  0xf0: 'CREATE', 0xf1: 'CALL', 0xf2: 'CALLCODE', 0xf3: 'RETURN', 0xf4: 'DELEGATECALL',
  0xf5: 'CREATE2', 0xfa: 'STATICCALL', 0xfd: 'REVERT', 0xfe: 'INVALID', 0xff: 'SELFDESTRUCT',
};

function cleanHex(raw: string): string {
  return (raw || '').replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '').toLowerCase();
}

export function disassembleBytecode(rawHex: string, maxInstructions = 160): {
  instructions: DisassembledInstruction[];
  counts: Record<string, number>;
  totalInstructions: number;
} {
  const hex = cleanHex(rawHex);
  const instructions: DisassembledInstruction[] = [];
  const counts: Record<string, number> = {};
  let totalInstructions = 0;

  let i = 0;
  while (i + 2 <= hex.length) {
    const pc = i / 2;
    const byteHex = hex.slice(i, i + 2);
    const byteVal = parseInt(byteHex, 16);
    i += 2;

    let opcode = '';
    let operand: string | undefined;

    if (byteVal >= 0x60 && byteVal <= 0x7f) {
      const pushBytes = byteVal - 0x5f;
      opcode = `PUSH${pushBytes}`;
      operand = `0x${hex.slice(i, i + pushBytes * 2)}`;
      i += pushBytes * 2;
    } else if (byteVal >= 0x80 && byteVal <= 0x8f) {
      opcode = `DUP${byteVal - 0x7f}`;
    } else if (byteVal >= 0x90 && byteVal <= 0x9f) {
      opcode = `SWAP${byteVal - 0x8f}`;
    } else {
      opcode = OPCODES[byteVal] ?? `OP_0x${byteHex.toUpperCase()}`;
    }

    totalInstructions++;
    counts[opcode] = (counts[opcode] ?? 0) + 1;
    if (instructions.length < maxInstructions) {
      instructions.push({ pc, opcode, byteHex, operand });
    }
  }

  return { instructions, counts, totalInstructions };
}

export function analyzeBytecode(creationHex: string, runtimeHex: string): BytecodeAnalysis {
  const cHex = cleanHex(creationHex);
  const rHex = cleanHex(runtimeHex || creationHex);

  const creationBytes = Math.floor(cHex.length / 2);
  const runtimeBytes = Math.floor(rHex.length / 2);
  const constructorOverheadBytes = Math.max(0, creationBytes - runtimeBytes);

  const EIP170_LIMIT = 24_576;
  const EIP3860_LIMIT = 49_152;
  const eip170Pct = Math.min(100, Math.round((runtimeBytes / EIP170_LIMIT) * 100));
  const eip3860Pct = Math.min(100, Math.round((creationBytes / EIP3860_LIMIT) * 100));

  // Extract trailing CBOR metadata (Solidity appends a264697066735822...0033 or a265627a7a7231...)
  let cborTrailerHex: string | null = null;
  let metadataHint = 'No CBOR metadata trailer detected (bytecode hash may be set to none).';
  const ipfsIdx = rHex.lastIndexOf('a264697066735822');
  const bzzrIdx = rHex.lastIndexOf('a265627a7a7231');
  if (ipfsIdx !== -1 && rHex.length - ipfsIdx <= 200) {
    cborTrailerHex = `0x${rHex.slice(ipfsIdx)}`;
    metadataHint = 'IPFS CBOR metadata trailer found (solc default metadata hash).';
  } else if (bzzrIdx !== -1 && rHex.length - bzzrIdx <= 200) {
    cborTrailerHex = `0x${rHex.slice(bzzrIdx)}`;
    metadataHint = 'Swarm (bzzr1) CBOR metadata trailer found.';
  }

  const dis = disassembleBytecode(rHex, 160);
  const counts = dis.counts;

  const histogram = Object.entries(counts)
    .map(([opcode, count]) => ({ opcode, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 14);

  const riskyDefs: Array<{ op: string; severity: RiskyOpcodeHit['severity']; reason: string }> = [
    { op: 'SELFDESTRUCT', severity: 'Critical', reason: 'Deprecated post-Cancun (EIP-6780); irreversible fund destruction risk.' },
    { op: 'DELEGATECALL', severity: 'High', reason: 'Executes foreign code in caller storage context; verify target immutability.' },
    { op: 'CALLCODE', severity: 'High', reason: 'Legacy unsafe delegatecall predecessor.' },
    { op: 'ORIGIN', severity: 'High', reason: 'tx.origin detected in bytecode; vulnerable to phishing authorization bypass.' },
    { op: 'CALL', severity: 'Medium', reason: 'External call opcode present; verify reentrancy protection (CEI).' },
    { op: 'CREATE2', severity: 'Medium', reason: 'Deterministic deployment opcode; ensure initcode/salt validation.' },
    { op: 'TIMESTAMP', severity: 'Info', reason: 'Reads block.timestamp (validators can drift ±15s).' },
    { op: 'BLOCKHASH', severity: 'Info', reason: 'Reads historical blockhash (avoid for randomness).' },
  ];

  const riskyOpcodes: RiskyOpcodeHit[] = [];
  for (const def of riskyDefs) {
    if (counts[def.op]) {
      riskyOpcodes.push({
        opcode: def.op,
        count: counts[def.op],
        severity: def.severity,
        reason: def.reason,
      });
    }
  }

  const storageOps = (counts['SLOAD'] ?? 0) + (counts['SSTORE'] ?? 0) + (counts['TLOAD'] ?? 0) + (counts['TSTORE'] ?? 0);
  const externalCallOps = (counts['CALL'] ?? 0) + (counts['DELEGATECALL'] ?? 0) + (counts['STATICCALL'] ?? 0) + (counts['CALLCODE'] ?? 0);
  const jumpOps = (counts['JUMP'] ?? 0) + (counts['JUMPI'] ?? 0);
  const pushOps = Object.entries(counts)
    .filter(([k]) => k.startsWith('PUSH'))
    .reduce((sum, [, v]) => sum + v, 0);
  const logOps = (counts['LOG0'] ?? 0) + (counts['LOG1'] ?? 0) + (counts['LOG2'] ?? 0) + (counts['LOG3'] ?? 0) + (counts['LOG4'] ?? 0);

  return {
    creationBytes,
    runtimeBytes,
    constructorOverheadBytes,
    eip170Pct,
    eip3860Pct,
    overEip170: runtimeBytes > EIP170_LIMIT,
    overEip3860: creationBytes > EIP3860_LIMIT,
    cborTrailerHex,
    cborDetected: Boolean(cborTrailerHex),
    metadataHint,
    totalInstructions: dis.totalInstructions,
    disassembly: dis.instructions,
    histogram,
    riskyOpcodes,
    storageOps,
    externalCallOps,
    jumpOps,
    pushOps,
    logOps,
  };
}
