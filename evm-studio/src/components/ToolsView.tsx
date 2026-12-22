import { useMemo, useState } from 'react';
import { ethers } from 'ethers';
import { Calculator, CheckCircle2, KeyRound, ShieldCheck, Users, XCircle } from 'lucide-react';
import type { TestAccount } from '../types/studio';
import type { EvmChainState } from '../lib/localEvm';
import { shortenHex } from '../lib/localEvm';
import { computeMerkleProof, validateGroth16Inputs } from '../lib/zkEngine';
import { decodeAbiCall, encodeAbiCall } from '../lib/solidityUtils';

interface ToolsViewProps {
  chain: EvmChainState;
  accounts: TestAccount[];
  selectedAccountIndex: number;
  onSelectAccount: (index: number) => void;
  onCreateProposal: (to: string, valueEth: string, desc: string) => void;
  onConfirmProposal: (proposalId: number, signerIndex: number, executeNow: boolean) => void;
  onOpenWizard: () => void;
}

export function ToolsView({
  chain,
  accounts,
  selectedAccountIndex,
  onSelectAccount,
  onCreateProposal,
  onConfirmProposal,
  onOpenWizard,
}: ToolsViewProps) {
  const [toolTab, setToolTab] = useState<'zk' | 'multisig' | 'devutils'>('zk');

  // ZK Merkle proof state
  const [leavesText, setLeavesText] = useState('alice:100\nbob:250\ncarol:400\ndave:600');
  const [leafIndex, setLeafIndex] = useState(1);

  // Groth16 BN254 validator state
  const [publicSignal, setPublicSignal] = useState('42');
  const [pointAx, setPointAx] = useState('128945612398745');
  const [pointAy, setPointAy] = useState('987654321123456');

  // MultiSig proposal form
  const [msTo, setMsTo] = useState(accounts[4]?.address ?? '');
  const [msValue, setMsValue] = useState('1.5');
  const [msDesc, setMsDesc] = useState('Security audit bounty milestone');

  // Developer Utilities: Unit Converter + Keccak256 / 4-byte Selector + ABI Encode
  const [ethInput, setEthInput] = useState('1');
  const [sigInput, setSigInput] = useState('transfer(address,uint256)');
  const [hashInput, setHashInput] = useState('EVM Studio');
  const [checksumInput, setChecksumInput] = useState('0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266');
  const [abiSigInput, setAbiSigInput] = useState('transfer(address,uint256)');
  const [abiArgsInput, setAbiArgsInput] = useState('0x70997970C51812dc3A010C7d01b50e0d17dc79C8,1000000000000000000');
  const [decodeInput, setDecodeInput] = useState('');

  const merkleResult = useMemo(
    () => computeMerkleProof(leavesText.split('\n'), leafIndex),
    [leavesText, leafIndex],
  );
  const grothResult = useMemo(
    () => validateGroth16Inputs(publicSignal, pointAx, pointAy),
    [publicSignal, pointAx, pointAy],
  );

  const unitConversions = useMemo(() => {
    try {
      const wei = ethers.parseEther(ethInput.trim() || '0');
      return {
        wei: wei.toString(),
        gwei: ethers.formatUnits(wei, 'gwei'),
        eth: ethers.formatEther(wei),
        valid: true,
      };
    } catch {
      return { wei: 'Invalid number', gwei: '—', eth: '—', valid: false };
    }
  }, [ethInput]);

  const selectorOut = useMemo(() => {
    const clean = sigInput.trim();
    if (!clean) return { full: '—', selector: '—' };
    const full = ethers.id(clean);
    return { full, selector: full.slice(0, 10) };
  }, [sigInput]);

  const keccakTextOut = useMemo(() => {
    return ethers.keccak256(ethers.toUtf8Bytes(hashInput));
  }, [hashInput]);

  const checksumOut = useMemo(() => {
    try {
      return { valid: true, value: ethers.getAddress(checksumInput.trim()) };
    } catch {
      return { valid: false, value: 'Invalid Ethereum address' };
    }
  }, [checksumInput]);

  const encodedCalldata = useMemo(
    () => encodeAbiCall(abiSigInput, abiArgsInput),
    [abiSigInput, abiArgsInput],
  );

  const decodedCalldata = useMemo(() => {
    const candidate = decodeInput.trim() || (encodedCalldata.ok ? encodedCalldata.calldata : '');
    if (!candidate) return null;
    return decodeAbiCall(abiSigInput, candidate);
  }, [abiSigInput, decodeInput, encodedCalldata]);

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-slate-50 dark:bg-[#0B0E14] p-5 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Developer Tools, ZK & MultiSig
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real keccak256 Merkle proofs, BN254 Groth16 validator, MultiSig treasury, Unit Converter & Selector Calculator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#11161F]">
            {([
              ['zk', 'ZK Proof Verifier'],
              ['multisig', `MultiSig (${chain.multisigProposals.length})`],
              ['devutils', 'Unit & Hash Utils'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setToolTab(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  toolTab === id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenWizard}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
          >
            Deploy Wizard
          </button>
        </div>
      </div>

      {toolTab === 'zk' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-500" />
              <h2 className="text-sm font-semibold">Merkle Inclusion Proof (Keccak-256)</h2>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Dataset Leaves (one entry per line)
              </label>
              <textarea
                rows={4}
                value={leavesText}
                onChange={(e) => setLeavesText(e.target.value)}
                className="w-full p-2.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
              />
            </div>

            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Prove Leaf Index:</label>
              <input
                type="number"
                min={0}
                max={Math.max(0, merkleResult.leaves.length - 1)}
                value={leafIndex}
                onChange={(e) => setLeafIndex(Number(e.target.value) || 0)}
                className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
              />
              <span className={`ml-auto text-xs font-semibold flex items-center gap-1 ${merkleResult.verified ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                {merkleResult.verified ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                {merkleResult.verified ? 'Proof Verified' : 'Invalid'}
              </span>
            </div>

            <div className="space-y-2 text-[11px] font-mono">
              <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] break-all">
                <div className="text-slate-500 mb-0.5 font-sans">Merkle Root</div>
                {merkleResult.root}
              </div>
              <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] break-all">
                <div className="text-slate-500 mb-0.5 font-sans">Leaf Hash (#{merkleResult.leafIndex})</div>
                {merkleResult.leafHash}
              </div>
              <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] break-all space-y-1">
                <div className="text-slate-500 font-sans">Proof Path ({merkleResult.proof.length} hashes)</div>
                {merkleResult.proof.map((p, i) => (
                  <div key={i}>{i}: {p}</div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-500" />
              <h2 className="text-sm font-semibold">Groth16 BN254 Signal & Point Verifier</h2>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Public Signal input[0]</label>
                <input
                  type="text"
                  value={publicSignal}
                  onChange={(e) => setPublicSignal(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Point A.x</label>
                  <input
                    type="text"
                    value={pointAx}
                    onChange={(e) => setPointAx(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Point A.y</label>
                  <input
                    type="text"
                    value={pointAy}
                    onChange={(e) => setPointAy(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              {grothResult.checks.map((c) => (
                <div key={c.label} className="flex items-start gap-2.5 p-2.5 rounded border border-slate-200 dark:border-slate-800 text-xs">
                  {c.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold">{c.label}</div>
                    <div className="text-slate-500 dark:text-slate-400 text-[11px]">{c.detail}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] font-mono text-[11px] break-all">
              <div className="text-slate-500 font-sans mb-0.5">Proof Commitment Hash (keccak256)</div>
              {grothResult.proofHash}
            </div>
          </div>
        </div>
      )}

      {toolTab === 'multisig' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-500" />
              <h2 className="text-sm font-semibold">New Proposal (2-of-3 Signers)</h2>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Active Signer Account</label>
              <select
                value={selectedAccountIndex}
                onChange={(e) => onSelectAccount(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
              >
                {accounts.slice(0, 3).map((a) => (
                  <option key={a.index} value={a.index}>
                    {a.label} ({shortenHex(a.address)})
                  </option>
                ))}
              </select>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!msTo.trim()) return;
                onCreateProposal(msTo.trim(), msValue.trim() || '0.1', msDesc.trim() || 'Treasury transfer');
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Recipient Address</label>
                <input
                  type="text"
                  value={msTo}
                  onChange={(e) => setMsTo(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Amount (ETH)</label>
                <input
                  type="text"
                  value={msValue}
                  onChange={(e) => setMsValue(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Description</label>
                <input
                  type="text"
                  value={msDesc}
                  onChange={(e) => setMsDesc(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
              >
                Create MultiSig Proposal
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
              Active & Executed Proposals
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {chain.multisigProposals.map((p) => {
                const activeAddr = accounts[selectedAccountIndex]?.address;
                const alreadySigned = p.confirmations.includes(activeAddr);
                const canExecute = p.confirmations.length >= p.requiredConfirmations && !p.executed;
                return (
                  <div key={p.id} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold">
                          Proposal #{p.id} · {p.valueEth} ETH
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{p.description}</div>
                      </div>
                      <span className={`text-xs font-semibold ${p.executed ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                        {p.executed ? 'Executed' : `${p.confirmations.length}/${p.requiredConfirmations} Confirmations`}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      To: {p.to} {p.txHash ? `· Tx: ${shortenHex(p.txHash)}` : ''}
                    </div>
                    {!p.executed && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          disabled={alreadySigned}
                          onClick={() => onConfirmProposal(p.id, selectedAccountIndex, false)}
                          className="px-3 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                        >
                          {alreadySigned ? `Signed by #${selectedAccountIndex}` : `Confirm as Account #${selectedAccountIndex}`}
                        </button>
                        <button
                          type="button"
                          disabled={!canExecute && alreadySigned}
                          onClick={() => onConfirmProposal(p.id, Math.min(2, selectedAccountIndex === 0 ? 1 : selectedAccountIndex), true)}
                          className="px-3 py-1.5 text-xs font-semibold rounded bg-blue-600 hover:bg-blue-700 text-white"
                        >
                          {canExecute ? 'Execute On-Chain' : 'Co-Sign & Execute'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {toolTab === 'devutils' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-blue-500" />
              <h2 className="text-sm font-semibold">ETH / Gwei / Wei Unit Converter</h2>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Ether Amount</label>
              <input
                type="text"
                value={ethInput}
                onChange={(e) => setEthInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
              />
            </div>
            <div className="space-y-2 text-xs font-mono">
              <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] flex justify-between gap-2">
                <span className="text-slate-500 font-sans">Wei (10^18)</span>
                <span className="break-all text-right">{unitConversions.wei}</span>
              </div>
              <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] flex justify-between gap-2">
                <span className="text-slate-500 font-sans">Gwei (10^9)</span>
                <span className="break-all text-right">{unitConversions.gwei}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <label className="block text-xs font-medium">EIP-55 Address Checksum Validator</label>
              <input
                type="text"
                value={checksumInput}
                onChange={(e) => setChecksumInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
              />
              <div className={`p-2.5 rounded font-mono text-[11px] break-all ${checksumOut.valid ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/10 text-red-600 dark:text-red-400'}`}>
                {checksumOut.value}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-500" />
              <h2 className="text-sm font-semibold">4-Byte Selector & Keccak-256 Hasher</h2>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Function / Event Signature</label>
              <input
                type="text"
                value={sigInput}
                onChange={(e) => setSigInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
              />
            </div>
            <div className="space-y-2 text-[11px] font-mono">
              <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14]">
                <div className="text-slate-500 font-sans mb-0.5">4-Byte Function Selector</div>
                <span className="text-blue-600 dark:text-blue-400 font-semibold">{selectorOut.selector}</span>
              </div>
              <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] break-all">
                <div className="text-slate-500 font-sans mb-0.5">Full Event Topic0 / Keccak-256</div>
                {selectorOut.full}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <label className="block text-xs font-medium">UTF-8 Keccak-256 Hash</label>
              <input
                type="text"
                value={hashInput}
                onChange={(e) => setHashInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
              />
              <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] font-mono text-[11px] break-all">
                {keccakTextOut}
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">ABI Calldata Encoder & Decoder</h2>
              <span className="text-[11px] font-mono text-slate-500">ethers.Interface</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Function Signature</label>
                <input
                  type="text"
                  value={abiSigInput}
                  onChange={(e) => setAbiSigInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Arguments (comma-separated)</label>
                <input
                  type="text"
                  value={abiArgsInput}
                  onChange={(e) => setAbiArgsInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
                />
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#0B0E14] space-y-1">
              <div className="text-[11px] text-slate-500">Encoded Calldata</div>
              {encodedCalldata.ok ? (
                <div className="font-mono text-[11px] break-all text-blue-600 dark:text-blue-400">
                  {encodedCalldata.calldata}
                </div>
              ) : (
                <div className="font-mono text-[11px] text-red-500">{encodedCalldata.error}</div>
              )}
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Decode Raw Calldata (optional override)</label>
              <input
                type="text"
                value={decodeInput}
                onChange={(e) => setDecodeInput(e.target.value)}
                placeholder="Defaults to encoded calldata above — or paste any 0x... tx input"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14]"
              />
            </div>

            {decodedCalldata && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                {decodedCalldata.ok ? (
                  <table className="w-full text-[11px] font-mono text-left">
                    <thead className="bg-slate-50 dark:bg-[#0F141D] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-1.5 px-3 font-medium">Param</th>
                        <th className="py-1.5 px-3 font-medium">Type</th>
                        <th className="py-1.5 px-3 font-medium">Decoded Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {decodedCalldata.params.map((p) => (
                        <tr key={p.label}>
                          <td className="py-1.5 px-3 text-slate-500">{p.label}</td>
                          <td className="py-1.5 px-3 text-blue-600 dark:text-blue-400">{p.type}</td>
                          <td className="py-1.5 px-3 break-all">{p.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-3 text-[11px] font-mono text-red-500">{decodedCalldata.error}</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
