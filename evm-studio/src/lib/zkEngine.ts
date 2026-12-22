import { ethers } from 'ethers';

export interface MerkleProofResult {
  root: string;
  leafHash: string;
  proof: string[];
  verified: boolean;
  leaves: string[];
  leafIndex: number;
}

function hashPair(a: string, b: string): string {
  const [first, second] = a.toLowerCase() < b.toLowerCase() ? [a, b] : [b, a];
  return ethers.solidityPackedKeccak256(['bytes32', 'bytes32'], [first, second]);
}

export function computeMerkleProof(rawItems: string[], targetIndex: number): MerkleProofResult {
  const cleanItems = rawItems.map((s) => s.trim()).filter(Boolean);
  if (cleanItems.length === 0) {
    return {
      root: ethers.ZeroHash,
      leafHash: ethers.ZeroHash,
      proof: [],
      verified: false,
      leaves: [],
      leafIndex: 0,
    };
  }

  const leaves = cleanItems.map((item) => ethers.keccak256(ethers.toUtf8Bytes(item)));
  const safeIndex = Math.max(0, Math.min(targetIndex, leaves.length - 1));
  const proof: string[] = [];

  let level = [...leaves];
  let idx = safeIndex;

  while (level.length > 1) {
    const nextLevel: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      if (i === idx || i + 1 === idx) {
        const sibling = i === idx ? right : left;
        if (i + 1 < level.length) proof.push(sibling);
      }
      nextLevel.push(hashPair(left, right));
    }
    idx = Math.floor(idx / 2);
    level = nextLevel;
  }

  const root = level[0];
  const leafHash = leaves[safeIndex];
  const verified = verifyMerkleProof(leafHash, proof, root);

  return { root, leafHash, proof, verified, leaves, leafIndex: safeIndex };
}

export function verifyMerkleProof(leafHash: string, proof: string[], root: string): boolean {
  let computed = leafHash;
  for (const sibling of proof) {
    computed = hashPair(computed, sibling);
  }
  return computed.toLowerCase() === root.toLowerCase();
}

export const SNARK_SCALAR_FIELD = BigInt(
  '21888242871839275222246405745257275088548364400416034343698204186575808495617',
);

export function validateGroth16Inputs(publicInput: string, ax: string, ay: string): {
  valid: boolean;
  proofHash: string;
  checks: Array<{ label: string; passed: boolean; detail: string }>;
} {
  let pubVal = 0n;
  let axVal = 0n;
  let ayVal = 0n;
  let parseOk = true;
  try {
    pubVal = BigInt(publicInput.trim());
    axVal = BigInt(ax.trim());
    ayVal = BigInt(ay.trim());
  } catch {
    parseOk = false;
  }

  const inField = parseOk && pubVal >= 0n && pubVal < SNARK_SCALAR_FIELD;
  const nonZeroPoint = parseOk && axVal !== 0n && ayVal !== 0n;
  const proofHash = parseOk
    ? ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['uint256', 'uint256', 'uint256'], [axVal, ayVal, pubVal]),
      )
    : ethers.ZeroHash;

  return {
    valid: parseOk && inField && nonZeroPoint,
    proofHash,
    checks: [
      {
        label: 'Numeric Field Parsing',
        passed: parseOk,
        detail: parseOk ? 'Public signal and G1 coordinates parsed cleanly.' : 'Invalid integer or hex input.',
      },
      {
        label: 'BN254 Scalar Field Bound',
        passed: inField,
        detail: inField ? 'Signal is strictly below r = 218882...95617.' : 'Public signal exceeds BN254 scalar field.',
      },
      {
        label: 'Non-Zero Curve Point',
        passed: nonZeroPoint,
        detail: nonZeroPoint ? 'G1 proof point A is non-degenerate.' : 'Proof point coordinates cannot be zero.',
      },
    ],
  };
}
