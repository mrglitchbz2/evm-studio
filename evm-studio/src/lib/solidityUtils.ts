import { ethers } from 'ethers';
import type { WorkspaceFile } from '../types/studio';

/**
 * Estimates contract deployment gas from creation bytecode hex using
 * EIP-2028 calldata pricing, EIP-3860 initcode word cost, CREATE base gas,
 * and deployed runtime storage estimate.
 */
export function estimateDeploymentGas(
  creationBytecodeHex: string,
  runtimeSizeBytes: number,
  baseFeeGwei: number,
): {
  totalGas: number;
  calldataGas: number;
  initcodeWordGas: number;
  storageGas: number;
  estimatedEth: string;
} {
  const hex = (creationBytecodeHex || '').replace(/^0x/i, '');
  let zeroBytes = 0;
  let nonZeroBytes = 0;
  for (let i = 0; i + 1 < hex.length; i += 2) {
    if (hex[i] === '0' && hex[i + 1] === '0') zeroBytes++;
    else nonZeroBytes++;
  }
  const creationBytes = zeroBytes + nonZeroBytes;
  const calldataGas = zeroBytes * 4 + nonZeroBytes * 16;
  const initcodeWordGas = Math.ceil(creationBytes / 32) * 2;
  const storageGas = Math.max(0, runtimeSizeBytes) * 200;
  const createBase = 32000;
  const totalGas = createBase + calldataGas + initcodeWordGas + storageGas;
  const ethVal = (totalGas * Math.max(0.01, baseFeeGwei)) / 1e9;
  return {
    totalGas,
    calldataGas,
    initcodeWordGas,
    storageGas,
    estimatedEth: ethVal < 0.00001 ? ethVal.toFixed(8) : ethVal.toFixed(6),
  };
}

/**
 * Flattens a Solidity file and its local workspace imports into a single
 * self-contained source file ready for block explorer verification.
 */
export function flattenSoliditySources(
  entryPath: string,
  files: WorkspaceFile[],
): { flattened: string; includedFiles: string[] } {
  const byPath = new Map<string, WorkspaceFile>();
  for (const f of files) {
    if (f.language === 'solidity') {
      byPath.set(f.path, f);
    }
  }
  const visited = new Set<string>();
  const chunks: string[] = [];
  const includedFiles: string[] = [];

  const visit = (filePath: string) => {
    if (visited.has(filePath)) return;
    visited.add(filePath);
    const file = byPath.get(filePath);
    if (!file) return;

    const lines = file.content.split('\n');
    const kept: string[] = [];
    for (const line of lines) {
      const importMatch = line.match(/^\s*import\s+(?:.+?\s+from\s+)?["']([^"']+)["']\s*;/);
      if (importMatch) {
        const rawTarget = importMatch[1];
        const normalized = rawTarget.replace(/^\.\//, '');
        const resolved =
          byPath.has(rawTarget)
            ? rawTarget
            : byPath.has(normalized)
              ? normalized
              : files.find((f) => f.language === 'solidity' && rawTarget.endsWith(f.name))?.path;
        if (resolved) {
          visit(resolved);
          continue;
        }
        kept.push(`// External import: ${line.trim()}`);
        continue;
      }
      if (/^\s*\/\/\s*SPDX-License-Identifier:/i.test(line) && includedFiles.length > 0) continue;
      if (/^\s*pragma\s+solidity\b/.test(line) && includedFiles.length > 0) continue;
      kept.push(line);
    }
    includedFiles.push(filePath);
    chunks.push(`// ===== File: ${filePath} =====\n${kept.join('\n').trim()}`);
  };

  visit(entryPath);
  const header = `// Flattened by EVM Studio\n// Entry: ${entryPath}\n// Files merged: ${includedFiles.length}\n`;
  return {
    flattened: `${header}\n${chunks.join('\n\n')}\n`,
    includedFiles,
  };
}

/**
 * Encodes a function signature and comma-separated argument list into ABI calldata.
 */
export function encodeAbiCall(
  signature: string,
  rawArgs: string,
): { ok: true; calldata: string; selector: string } | { ok: false; error: string } {
  const cleanSig = signature.trim();
  if (!cleanSig) return { ok: false, error: 'Enter a function signature such as transfer(address,uint256).' };
  try {
    const iface = new ethers.Interface([`function ${cleanSig}`]);
    const fragment = iface.fragments[0];
    if (!fragment || fragment.type !== 'function') {
      return { ok: false, error: 'Signature must be a valid Solidity function signature.' };
    }
    const fnName = (fragment as ethers.FunctionFragment).name;
    const args = rawArgs.trim()
      ? rawArgs.split(',').map((item) => {
          const v = item.trim();
          if (v === 'true') return true;
          if (v === 'false') return false;
          if (/^-?\d+$/.test(v) && v.length > 15) return BigInt(v);
          return v;
        })
      : [];
    const calldata = iface.encodeFunctionData(fnName, args);
    return { ok: true, calldata, selector: calldata.slice(0, 10) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to encode calldata.' };
  }
}

/**
 * Decodes ABI calldata against a Solidity function signature into readable parameters.
 */
export function decodeAbiCall(
  signature: string,
  calldataHex: string,
): { ok: true; name: string; params: Array<{ label: string; type: string; value: string }> } | { ok: false; error: string } {
  const cleanSig = signature.trim();
  const cleanData = calldataHex.trim().startsWith('0x') ? calldataHex.trim() : `0x${calldataHex.trim()}`;
  if (!cleanSig) return { ok: false, error: 'Function signature is required.' };
  try {
    const iface = new ethers.Interface([`function ${cleanSig}`]);
    const fragment = iface.fragments[0] as ethers.FunctionFragment;
    const decoded = iface.decodeFunctionData(fragment, cleanData);
    const params = fragment.inputs.map((inp, idx) => ({
      label: inp.name || `arg${idx}`,
      type: inp.type,
      value: String(decoded[idx]),
    }));
    return { ok: true, name: fragment.name, params };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to decode calldata.' };
  }
}
