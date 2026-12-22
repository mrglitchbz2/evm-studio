import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileDown,
  Hammer,
  KeyRound,
  Play,
  Rocket,
  Sparkles,
  Stethoscope,
  Wand2,
} from 'lucide-react';
import type {
  AuditReport,
  CompilationResult,
  DeployedContract,
  DoctorDiagnostic,
  NetworkConfig,
  RightPanelTab,
  TestAccount,
} from '../types/studio';
import { SOLIDITY_BRANCHES, SOLIDITY_VERSIONS, detectPragmaVersion, type SolidityVersionInfo } from '../lib/solidityVersions';
import { estimateDeploymentGas } from '../lib/solidityUtils';
import { shortenHex, signMessageWithAccount } from '../lib/localEvm';
import { downloadTextFile } from '../lib/electronTemplates';
import { explainContractLocally } from '../lib/testGenerator';
import { BytecodeInspector } from './BytecodeInspector';

interface RightWorkbenchProps {
  tab: RightPanelTab;
  onChangeTab: (t: RightPanelTab) => void;
  activeCode: string;
  activeFileName: string;
  activeFilePath: string;
  baseFeeGwei: number;
  compilerVersionLabel: string;
  selectedSolidityVersion: string;
  onChangeSolidityVersion: (v: string) => void;
  optimizerEnabled: boolean;
  onToggleOptimizer: (v: boolean) => void;
  optimizerRuns: number;
  onChangeOptimizerRuns: (v: number) => void;
  viaIR: boolean;
  onToggleViaIR: (v: boolean) => void;
  autoCompile: boolean;
  onToggleAutoCompile: (v: boolean) => void;
  isCompiling: boolean;
  compilation: CompilationResult | null;
  onCompile: () => Promise<void>;
  onFlattenActive: () => void;
  networks: NetworkConfig[];
  selectedNetworkId: string;
  onSelectNetwork: (id: string) => void;
  accounts: TestAccount[];
  selectedAccountIndex: number;
  onSelectAccount: (i: number) => void;
  deployedContracts: DeployedContract[];
  onDeploy: (args: { contractName: string; valueEth: string; constructorArgs: string[]; networkId: string }) => void;
  onCallContract: (params: { contractAddress: string; methodName: string; args: string[]; valueEth: string }) => void;
  onSendEth: (to: string, valueEth: string) => void;
  onOpenWizard: () => void;
  doctorDiagnostics: DoctorDiagnostic[];
  onApplyDoctorFix: (d: DoctorDiagnostic) => void;
  onFixAllSpelling: () => void;
  onJumpToLine: (line: number) => void;
  auditReport: AuditReport;
  onRefactor: (action: 'cei-reentrancy' | 'fix-tx-origin' | 'pin-pragma' | 'add-natspec' | 'optimize-loops' | 'add-zero-check') => void;
  onGenerateSplitTest: () => void;
}

export function RightWorkbench({
  tab,
  onChangeTab,
  activeCode,
  activeFileName,
  activeFilePath,
  baseFeeGwei,
  compilerVersionLabel,
  selectedSolidityVersion,
  onChangeSolidityVersion,
  optimizerEnabled,
  onToggleOptimizer,
  optimizerRuns,
  onChangeOptimizerRuns,
  viaIR,
  onToggleViaIR,
  autoCompile,
  onToggleAutoCompile,
  isCompiling,
  compilation,
  onCompile,
  onFlattenActive,
  networks,
  selectedNetworkId,
  onSelectNetwork,
  accounts,
  selectedAccountIndex,
  onSelectAccount,
  deployedContracts,
  onDeploy,
  onCallContract,
  onSendEth,
  onOpenWizard,
  doctorDiagnostics,
  onApplyDoctorFix,
  onFixAllSpelling,
  onJumpToLine,
  auditReport,
  onRefactor,
  onGenerateSplitTest,
}: RightWorkbenchProps) {
  const [selectedContractName, setSelectedContractName] = useState('');
  const [deployValue, setDeployValue] = useState('0');
  const [ctorArgs, setCtorArgs] = useState('');
  const [callArgsMap, setCallArgsMap] = useState<Record<string, string>>({});
  const [callValueMap, setCallValueMap] = useState<Record<string, string>>({});
  const [transferTo, setTransferTo] = useState(accounts[3]?.address ?? '');
  const [transferAmount, setTransferAmount] = useState('1.0');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [signMsg, setSignMsg] = useState('Authorize EVM Studio local deployment');
  const [signatureOut, setSignatureOut] = useState('');
  const [inspectArtifactName, setInspectArtifactName] = useState<string | null>(null);
  const [versionBranch, setVersionBranch] = useState<'all' | SolidityVersionInfo['branch']>('all');
  const [versionSearch, setVersionSearch] = useState('');

  const compiledNames = compilation?.contracts.map((c) => c.name) ?? [];
  const activeCompiledName =
    compiledNames.includes(selectedContractName)
      ? selectedContractName
      : compiledNames.includes(auditReport.contractName)
        ? auditReport.contractName
        : compiledNames[0] ?? auditReport.contractName;

  const activeAccount = accounts[selectedAccountIndex] ?? accounts[0];
  const aiSummary = explainContractLocally(activeCode, auditReport);
  const selectedVersionMeta = SOLIDITY_VERSIONS.find((v) => v.version === selectedSolidityVersion);
  const detectedPragma = detectPragmaVersion(activeCode);
  const inspectingArtifact = compilation?.contracts.find((c) => c.name === inspectArtifactName);

  const filteredVersions = SOLIDITY_VERSIONS.filter((v) => {
    if (versionBranch !== 'all' && v.branch !== versionBranch) return false;
    const q = versionSearch.trim().toLowerCase();
    if (!q) return true;
    return v.version.includes(q) || v.label.toLowerCase().includes(q) || v.highlights.toLowerCase().includes(q);
  });

  const sortedArtifacts = compilation
    ? [...compilation.contracts].sort((a, b) => {
        const aActive = a.file === activeFilePath || a.name === auditReport.contractName ? 0 : 1;
        const bActive = b.file === activeFilePath || b.name === auditReport.contractName ? 0 : 1;
        return aActive - bActive || a.name.localeCompare(b.name);
      })
    : [];

  const handleCopy = (label: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleSign = async () => {
    if (!signMsg.trim()) return;
    const sig = await signMessageWithAccount(activeAccount, signMsg);
    setSignatureOut(sig);
  };

  const tabs: Array<{ id: RightPanelTab; label: string; icon: typeof Hammer; badge?: number }> = [
    { id: 'compiler', label: 'Compile', icon: Hammer },
    { id: 'deploy', label: 'Deploy', icon: Rocket },
    { id: 'doctor', label: 'Doctor', icon: Stethoscope, badge: doctorDiagnostics.length || undefined },
    { id: 'assistant', label: 'AI', icon: Sparkles },
  ];

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#11161F] border-l border-slate-200 dark:border-slate-800/80 overflow-hidden">
      <div className="flex items-center border-b border-slate-200 dark:border-slate-800/80 shrink-0" role="tablist">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeTab(item.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-1 text-[11px] font-medium border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? 'border-blue-500 text-blue-600 dark:text-blue-400 bg-blue-500/5'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="text-[10px] font-mono tabular-nums text-amber-600 dark:text-amber-400">
                  ({item.badge})
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {tab === 'compiler' && (
          <>
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Solidity Version ({SOLIDITY_VERSIONS.length} releases)
                  </label>
                  {detectedPragma && detectedPragma !== selectedSolidityVersion && (
                    <button
                      type="button"
                      onClick={() => {
                        const match = SOLIDITY_VERSIONS.find((v) => v.version === detectedPragma);
                        if (match) {
                          setVersionBranch('all');
                          setVersionSearch('');
                          onChangeSolidityVersion(match.version);
                        }
                      }}
                      className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Match ^{detectedPragma}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 flex-wrap">
                  {(['all', ...SOLIDITY_BRANCHES] as const).map((br) => (
                    <button
                      key={br}
                      type="button"
                      onClick={() => setVersionBranch(br)}
                      className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors ${
                        versionBranch === br
                          ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                          : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {br === 'all' ? 'All' : `${br}.x`}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={versionSearch}
                  onChange={(e) => setVersionSearch(e.target.value)}
                  placeholder="Filter version (e.g. 0.8.39, 0.7.6, 0.4.26)"
                  aria-label="Filter Solidity versions"
                  className="w-full px-2.5 py-1 text-[11px] font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />

                <select
                  value={filteredVersions.some((v) => v.version === selectedSolidityVersion) ? selectedSolidityVersion : (filteredVersions[0]?.version ?? selectedSolidityVersion)}
                  onChange={(e) => onChangeSolidityVersion(e.target.value)}
                  aria-label="Solidity compiler version"
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100"
                >
                  {SOLIDITY_BRANCHES.map((branch) => {
                    const group = filteredVersions.filter((v) => v.branch === branch);
                    if (group.length === 0) return null;
                    return (
                      <optgroup key={branch} label={`Solidity ${branch}.x (${group.length})`}>
                        {group.map((v) => (
                          <option key={v.version} value={v.version}>
                            solc {v.label}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
                {selectedVersionMeta && (
                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    {selectedVersionMeta.highlights} · Offline engine: solc {compilerVersionLabel} (auto-configured)
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={optimizerEnabled}
                    onChange={(e) => onToggleOptimizer(e.target.checked)}
                    className="rounded border-slate-400 accent-blue-600"
                  />
                  Optimizer
                </label>
                <div className="flex items-center gap-1">
                  {[1, 200, 10000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onChangeOptimizerRuns(preset)}
                      className={`px-1.5 py-0.5 text-[10px] font-mono rounded border ${
                        optimizerRuns === preset
                          ? 'border-blue-500 text-blue-600 dark:text-blue-400 bg-blue-500/10'
                          : 'border-slate-300 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {preset === 10000 ? '10k' : preset}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={1000000}
                    value={optimizerRuns}
                    onChange={(e) => onChangeOptimizerRuns(Number(e.target.value) || 200)}
                    aria-label="Optimizer runs"
                    className="w-16 px-1.5 py-0.5 text-[11px] font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={viaIR}
                    onChange={(e) => onToggleViaIR(e.target.checked)}
                    className="rounded border-slate-400 accent-blue-600"
                  />
                  Via-IR (Yul)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCompile}
                    onChange={(e) => onToggleAutoCompile(e.target.checked)}
                    className="rounded border-slate-400 accent-blue-600"
                  />
                  Auto-compile
                </label>
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={onCompile}
                  disabled={isCompiling}
                  className="flex-1 py-2 px-3 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Hammer className="w-3.5 h-3.5" />
                  {isCompiling ? 'Compiling...' : `Compile ${activeFileName}`}
                </button>
                <button
                  type="button"
                  onClick={onFlattenActive}
                  title="Download flattened Solidity file for verification"
                  aria-label="Flatten active contract"
                  className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs flex items-center gap-1"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Flatten
                </button>
              </div>
            </div>

            {compilation && (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className={`font-semibold ${compilation.success ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {compilation.success ? 'Compilation Succeeded' : 'Compilation Failed'}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {compilation.durationMs}ms · solc {compilation.compilerVersion.split('+')[0]}
                  </span>
                </div>

                {sortedArtifacts.map((c) => {
                  const runtimePct = Math.min(100, Math.round((c.deployedSizeBytes / 24576) * 100));
                  const creationPct = Math.min(100, Math.round((c.bytecodeSizeBytes / 49152) * 100));
                  const isActive = c.file === activeFilePath || c.name === auditReport.contractName;
                  const gasEst = estimateDeploymentGas(c.bytecode, c.deployedSizeBytes, baseFeeGwei);
                  return (
                    <div
                      key={`${c.file}-${c.name}`}
                      className={`p-3 rounded-lg border bg-slate-50 dark:bg-[#0B0E14] space-y-2 ${
                        isActive ? 'border-blue-500/40' : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-semibold font-mono">{c.name}</span>
                          {isActive && (
                            <span className="ml-1.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">Active</span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums shrink-0">{c.abi.length} ABI</span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] text-slate-500">
                          <span>Creation Code (EIP-3860 48 KB)</span>
                          <span className="font-mono tabular-nums">{c.bytecodeSizeBytes.toLocaleString()} B ({creationPct}%)</span>
                        </div>
                        <div className="h-1 w-full rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className={`h-full ${c.overEip3860Limit ? 'bg-red-500' : 'bg-indigo-500'}`} style={{ width: `${creationPct}%` }} />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-500 pt-0.5">
                          <span>Runtime Code (EIP-170 24 KB)</span>
                          <span className="font-mono tabular-nums">{c.deployedSizeBytes.toLocaleString()} B ({runtimePct}%)</span>
                        </div>
                        <div className="h-1 w-full rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className={`h-full ${c.overEip170Limit ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${runtimePct}%` }} />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-500 pt-1">
                          <span>Est. Deploy Gas</span>
                          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {gasEst.totalGas.toLocaleString()} (~{gasEst.estimatedEth} ETH)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(`abi-${c.name}`, JSON.stringify(c.abi, null, 2))}
                          className="flex-1 py-1 text-[10px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1"
                        >
                          {copiedKey === `abi-${c.name}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          ABI
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(`bin-${c.name}`, `0x${c.bytecode}`)}
                          className="flex-1 py-1 text-[10px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1"
                        >
                          {copiedKey === `bin-${c.name}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          Init
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(`rt-${c.name}`, `0x${c.deployedBytecode}`)}
                          className="flex-1 py-1 text-[10px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1"
                        >
                          {copiedKey === `rt-${c.name}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          Run
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectArtifactName(inspectArtifactName === c.name ? null : c.name)}
                          className="flex-1 py-1 text-[10px] font-medium rounded border border-blue-500/40 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10"
                        >
                          Analyze
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadTextFile(`${c.name}.json`, JSON.stringify(c, null, 2), 'application/json')}
                          aria-label={`Download ${c.name} artifact`}
                          className="p-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Download className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {inspectingArtifact && (
                  <div className="p-3 rounded-lg border border-blue-500/30 bg-white dark:bg-[#0F141D]">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold">Bytecode Analyzer · {inspectingArtifact.name}</span>
                      <button type="button" onClick={() => setInspectArtifactName(null)} className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">Close</button>
                    </div>
                    <BytecodeInspector
                      compact
                      contractName={inspectingArtifact.name}
                      creationBytecode={inspectingArtifact.bytecode}
                      runtimeBytecode={inspectingArtifact.deployedBytecode}
                      opcodes={inspectingArtifact.deployedOpcodes || inspectingArtifact.opcodes}
                      methodIdentifiers={inspectingArtifact.methodIdentifiers}
                      storageLayout={inspectingArtifact.storageLayout}
                      compilerVersion={compilation.compilerVersion.split('+')[0]}
                      evmVersion={compilation.evmVersion}
                    />
                  </div>
                )}

                {compilation.errors.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-500">Compiler Messages ({compilation.errors.length})</div>
                    {compilation.errors.map((err, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => err.line && onJumpToLine(err.line)}
                        className={`w-full text-left p-2 rounded border text-[11px] font-mono leading-relaxed ${
                          err.severity === 'error'
                            ? 'border-red-500/30 bg-red-500/5 text-red-700 dark:text-red-300'
                            : err.severity === 'info'
                              ? 'border-blue-500/20 bg-blue-500/5 text-blue-700 dark:text-blue-300'
                              : 'border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <div className="font-semibold uppercase text-[10px] mb-0.5">
                          {err.severity}{err.line ? ` · line ${err.line}` : ''}
                        </div>
                        <div className="break-words">{err.message}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'deploy' && (
          <>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Environment / Network</label>
                <select
                  value={selectedNetworkId}
                  onChange={(e) => onSelectNetwork(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                >
                  {networks.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} ({n.chainId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Test Wallet Account</label>
                  <button
                    type="button"
                    onClick={() => handleCopy('addr', activeAccount.address)}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    {copiedKey === 'addr' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <select
                  value={selectedAccountIndex}
                  onChange={(e) => onSelectAccount(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                >
                  {accounts.map((a) => (
                    <option key={a.index} value={a.index}>
                      #{a.index} {shortenHex(a.address, 4, 4)} · {a.balanceEth} ETH
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Value (ETH)</label>
                  <input
                    type="text"
                    value={deployValue}
                    onChange={(e) => setDeployValue(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Contract</label>
                  <select
                    value={activeCompiledName}
                    onChange={(e) => setSelectedContractName(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                  >
                    {(compiledNames.length ? compiledNames : [auditReport.contractName]).map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Constructor Args (comma separated)</label>
                <input
                  type="text"
                  value={ctorArgs}
                  onChange={(e) => setCtorArgs(e.target.value)}
                  placeholder="e.g. 1000000"
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onDeploy({
                      contractName: activeCompiledName,
                      valueEth: deployValue,
                      constructorArgs: ctorArgs.split(',').map((s) => s.trim()).filter(Boolean),
                      networkId: selectedNetworkId,
                    })
                  }
                  className="flex-1 py-2 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Rocket className="w-3.5 h-3.5" /> Deploy
                </button>
                <button
                  type="button"
                  onClick={onOpenWizard}
                  className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                >
                  Wizard
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Deployed Contracts ({deployedContracts.length})
              </div>
              {deployedContracts.slice(0, 5).map((c) => {
                const writeFns = c.abi.filter((i) => i.type === 'function' && i.name && i.stateMutability !== 'view' && i.stateMutability !== 'pure');
                return (
                  <div key={c.address} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{c.name}</span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">{c.balanceEth} ETH</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                      <span>{shortenHex(c.address, 6, 4)}</span>
                      <button type="button" onClick={() => handleCopy(c.address, c.address)} className="text-blue-500 hover:underline">
                        {copiedKey === c.address ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div className="space-y-1.5 pt-1">
                      {writeFns.slice(0, 3).map((fn) => {
                        const key = `${c.address}-${fn.name}`;
                        const placeholder = fn.inputs?.map((i) => `${i.name}:${i.type}`).join(', ') || 'no args';
                        return (
                          <div key={key} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                onCallContract({
                                  contractAddress: c.address,
                                  methodName: fn.name!,
                                  args: (callArgsMap[key] ?? '').split(',').map((s) => s.trim()).filter(Boolean),
                                  valueEth: callValueMap[key] ?? (fn.stateMutability === 'payable' ? '1.0' : '0'),
                                })
                              }
                              className="px-2 py-1 text-[11px] font-mono font-medium rounded bg-slate-900 dark:bg-blue-600/20 text-white dark:text-blue-300 border border-transparent dark:border-blue-500/30 hover:opacity-90 whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <Play className="w-2.5 h-2.5" /> {fn.name}
                            </button>
                            <input
                              type="text"
                              value={callArgsMap[key] ?? ''}
                              onChange={(e) => setCallArgsMap((p) => ({ ...p, [key]: e.target.value }))}
                              placeholder={fn.stateMutability === 'payable' ? 'ETH val' : placeholder}
                              onBlur={() => {
                                if (fn.stateMutability === 'payable' && callArgsMap[key]) {
                                  setCallValueMap((p) => ({ ...p, [key]: callArgsMap[key] }));
                                }
                              }}
                              className="flex-1 min-w-0 px-1.5 py-1 text-[11px] font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Quick ETH Transfer</div>
              <input
                type="text"
                value={transferTo}
                onChange={(e) => setTransferTo(e.target.value)}
                placeholder="Recipient 0x..."
                className="w-full px-2 py-1.5 text-[11px] font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  className="w-24 px-2 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                />
                <button
                  type="button"
                  onClick={() => onSendEth(transferTo, transferAmount)}
                  className="flex-1 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Send ETH
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> Sign Message (Wallet)
              </div>
              <input
                type="text"
                value={signMsg}
                onChange={(e) => setSignMsg(e.target.value)}
                className="w-full px-2 py-1.5 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
              />
              <button
                type="button"
                onClick={handleSign}
                className="w-full py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Sign with Account #{activeAccount.index}
              </button>
              {signatureOut && (
                <div className="p-2 rounded bg-slate-100 dark:bg-[#0B0E14] font-mono text-[10px] break-all text-slate-600 dark:text-slate-300">
                  {signatureOut}
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'doctor' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">
                {doctorDiagnostics.length} Diagnostic{doctorDiagnostics.length === 1 ? '' : 's'}
              </span>
              {doctorDiagnostics.some((d) => d.category === 'spelling') && (
                <button
                  type="button"
                  onClick={onFixAllSpelling}
                  className="px-2.5 py-1 text-[11px] font-medium rounded bg-blue-600 text-white hover:bg-blue-700"
                >
                  Fix All Typos
                </button>
              )}
            </div>

            {doctorDiagnostics.length === 0 ? (
              <div className="p-4 rounded-lg border border-emerald-500/20 bg-emerald-500/5 text-xs text-emerald-700 dark:text-emerald-300">
                No spelling typos, suspicious markers, or syntax defects detected in {activeFileName}.
              </div>
            ) : (
              <div className="space-y-2">
                {doctorDiagnostics.map((d) => (
                  <div key={d.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={`font-semibold flex items-center gap-1 ${d.severity === 'error' ? 'text-red-500' : 'text-amber-500'}`}>
                        <AlertCircle className="w-3 h-3" /> {d.category} · line {d.line}
                      </span>
                      <button
                        type="button"
                        onClick={() => onJumpToLine(d.line)}
                        className="text-blue-500 hover:underline"
                      >
                        Go
                      </button>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">{d.message}</p>
                    {d.replacement && (
                      <button
                        type="button"
                        onClick={() => onApplyDoctorFix(d)}
                        className="px-2 py-1 text-[11px] font-medium rounded border border-blue-500/40 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10"
                      >
                        Quick Fix → {d.replacement.trim()}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'assistant' && (
          <div className="space-y-3">
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-500" />
              Offline Code Assistant (No API Key)
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] text-xs whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-300 font-sans">
              {aiSummary}
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                One-Click Safe Refactoring
              </div>
              {([
                { id: 'cei-reentrancy', label: 'Fix Reentrancy (CEI order)' },
                { id: 'fix-tx-origin', label: 'Replace tx.origin → msg.sender' },
                { id: 'add-zero-check', label: 'Add Owner & Zero-Address Guard' },
                { id: 'pin-pragma', label: 'Pin Exact Pragma Version' },
                { id: 'optimize-loops', label: 'Optimize Loops (i++ → ++i)' },
                { id: 'add-natspec', label: 'Generate NatSpec Comments' },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onRefactor(item.id)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left transition-colors"
                >
                  <Wand2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onGenerateSplitTest}
              className="w-full py-2 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
            >
              Analyze & Open Split Test View
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
