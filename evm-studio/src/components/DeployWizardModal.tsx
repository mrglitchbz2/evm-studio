import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, Rocket, ShieldCheck, X } from 'lucide-react';
import type { AuditReport, CompilationResult, NetworkConfig, TestAccount } from '../types/studio';
import { shortenHex } from '../lib/localEvm';

interface DeployWizardModalProps {
  open: boolean;
  onClose: () => void;
  contractName: string;
  auditReport: AuditReport;
  compilation: CompilationResult | null;
  networks: NetworkConfig[];
  selectedNetworkId: string;
  onSelectNetwork: (id: string) => void;
  accounts: TestAccount[];
  selectedAccountIndex: number;
  onSelectAccount: (index: number) => void;
  onCompile: () => Promise<void>;
  onDeploy: (args: { contractName: string; valueEth: string; constructorArgs: string[]; networkId: string }) => void;
}

export function DeployWizardModal({
  open,
  onClose,
  contractName,
  auditReport,
  compilation,
  networks,
  selectedNetworkId,
  onSelectNetwork,
  accounts,
  selectedAccountIndex,
  onSelectAccount,
  onCompile,
  onDeploy,
}: DeployWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [valueEth, setValueEth] = useState('0');
  const [ctorArgs, setCtorArgs] = useState('');
  const [compiling, setCompiling] = useState(false);

  if (!open) return null;

  const net = networks.find((n) => n.id === selectedNetworkId) ?? networks[0];
  const acc = accounts[selectedAccountIndex] ?? accounts[0];
  const criticalCount = auditReport.summary.Critical + auditReport.summary.High;
  const compiledContract = compilation?.contracts.find((c) => c.name === contractName) ?? compilation?.contracts[0];
  const estGas = compiledContract ? Math.max(210_000, compiledContract.bytecodeSizeBytes * 280 + 180_000) : 480_000;
  const estCostNative = ((estGas * net.baseFeeGwei * net.gasMultiplier) / 1e9).toFixed(6);

  const handleCompileStep = async () => {
    setCompiling(true);
    try {
      await onCompile();
    } finally {
      setCompiling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Contract Deployment Wizard"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold">Deployment Wizard</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {contractName} · Step {step} of 3
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close deployment wizard"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center border-b border-slate-200 dark:border-slate-800 text-xs">
          {(['1. Security Gate', '2. Network & Signer', '3. Gas & Deploy'] as const).map((label, idx) => {
            const s = (idx + 1) as 1 | 2 | 3;
            const active = step === s;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(s)}
                className={`flex-1 py-2.5 text-center font-medium transition-colors border-b-2 ${
                  active
                    ? 'border-blue-500 text-blue-600 dark:text-blue-400 bg-blue-500/5'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="p-5 space-y-4">
          {step === 1 && (
            <div className="space-y-4">
              <div className={`p-4 rounded-lg border ${criticalCount > 0 ? 'border-red-500/30 bg-red-500/5' : 'border-emerald-500/30 bg-emerald-500/5'}`}>
                <div className="flex items-start gap-3">
                  {criticalCount > 0 ? (
                    <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-sm font-semibold">
                      {criticalCount > 0
                        ? `${criticalCount} Critical / High findings detected`
                        : 'Pre-flight security audit passed'}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Security Score: {auditReport.metrics.securityScore}/100 · Gas Score: {auditReport.metrics.gasEfficiencyScore}/100 · Total Findings: {auditReport.findings.length}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-sm font-medium">Compiler Artifact</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {compiledContract
                      ? `Compiled (${compiledContract.deployedSizeBytes.toLocaleString()} bytes deployed bytecode)`
                      : 'Not compiled yet — compile before deploying'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCompileStep}
                  disabled={compiling}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {compiling ? 'Compiling...' : compiledContract ? 'Recompile' : 'Compile Now'}
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Target Network</label>
                <select
                  value={selectedNetworkId}
                  onChange={(e) => onSelectNetwork(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100"
                >
                  {networks.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} (Chain ID {n.chainId}) {n.isLocal ? '· Local EVM' : '· Live Config'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Deployer Account</label>
                <select
                  value={selectedAccountIndex}
                  onChange={(e) => onSelectAccount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100"
                >
                  {accounts.map((a) => (
                    <option key={a.index} value={a.index}>
                      {a.label} ({shortenHex(a.address)}) — {a.balanceEth} ETH
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Value ({net.symbol})</label>
                  <input
                    type="text"
                    value={valueEth}
                    onChange={(e) => setValueEth(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Constructor Args (comma-sep)</label>
                  <input
                    type="text"
                    value={ctorArgs}
                    onChange={(e) => setCtorArgs(e.target.value)}
                    placeholder="e.g. 1000000"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400">Contract</span>
                  <span className="font-mono font-medium">{contractName}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400">Network</span>
                  <span className="font-medium">{net.name} · ID {net.chainId}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400">From Wallet</span>
                  <span className="font-mono">{shortenHex(acc.address)}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400">Estimated Gas</span>
                  <span className="font-mono tabular-nums">{estGas.toLocaleString()} units</span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400">Base Fee</span>
                  <span className="font-mono tabular-nums">{net.baseFeeGwei} Gwei</span>
                </div>
                <div className="flex justify-between px-4 py-2.5 bg-slate-50 dark:bg-[#0B0E14]">
                  <span className="font-medium">Estimated Fee</span>
                  <span className="font-mono font-semibold tabular-nums">{estCostNative} {net.symbol}</span>
                </div>
              </div>
              {!net.isLocal && (
                <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  External network selected: transaction will also be simulated & indexed inside your local EVM Studio Explorer.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14]">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2) : onClose())}
            className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            {step > 1 ? 'Back' : 'Cancel'}
          </button>
          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((step + 1) as 2 | 3)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              Continue <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onDeploy({
                  contractName,
                  valueEth,
                  constructorArgs: ctorArgs.split(',').map((s) => s.trim()).filter(Boolean),
                  networkId: net.id,
                });
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              <Rocket className="w-3.5 h-3.5" /> Deploy Contract
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
