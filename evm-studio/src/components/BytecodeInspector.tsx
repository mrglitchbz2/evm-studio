import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Cpu, Database, Download, ShieldAlert } from 'lucide-react';
import type { StorageLayoutItem } from '../types/studio';
import { analyzeBytecode } from '../lib/bytecodeAnalyzer';
import { downloadTextFile } from '../lib/electronTemplates';

interface BytecodeInspectorProps {
  contractName: string;
  creationBytecode: string;
  runtimeBytecode: string;
  opcodes?: string;
  methodIdentifiers?: Record<string, string>;
  storageLayout?: { storage?: StorageLayoutItem[] } | null;
  compilerVersion?: string;
  evmVersion?: string;
  compact?: boolean;
}

type InspectorTab = 'overview' | 'hex' | 'disasm' | 'selectors' | 'storage';

export function BytecodeInspector({
  contractName,
  creationBytecode,
  runtimeBytecode,
  opcodes = '',
  methodIdentifiers = {},
  storageLayout,
  compilerVersion,
  evmVersion,
  compact = false,
}: BytecodeInspectorProps) {
  const [subTab, setSubTab] = useState<InspectorTab>('overview');
  const [copied, setCopied] = useState<string | null>(null);

  const analysis = useMemo(
    () => analyzeBytecode(creationBytecode, runtimeBytecode),
    [creationBytecode, runtimeBytecode],
  );

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  };

  const selectors = Object.entries(methodIdentifiers);
  const storageItems = storageLayout?.storage ?? [];

  const tabs: Array<{ id: InspectorTab; label: string }> = [
    { id: 'overview', label: 'Analysis' },
    { id: 'hex', label: 'Creation & Runtime' },
    { id: 'disasm', label: `Disassembly (${analysis.totalInstructions})` },
    { id: 'selectors', label: `Selectors (${selectors.length})` },
    { id: 'storage', label: `Storage (${storageItems.length})` },
  ];

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0E14]">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {compilerVersion && (
          <span className="text-[11px] font-mono text-slate-500">
            solc {compilerVersion}
          </span>
        )}
      </div>

      {subTab === 'overview' && (
        <div className="space-y-3">
          <div className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'} gap-2.5`}>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14]">
              <div className="text-[11px] text-slate-500">Creation Code Size</div>
              <div className="text-base font-semibold font-mono tabular-nums mt-0.5">
                {analysis.creationBytes.toLocaleString()} B
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                EIP-3860 limit: {analysis.eip3860Pct}% of 48 KB
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14]">
              <div className="text-[11px] text-slate-500">Runtime Bytecode</div>
              <div className="text-base font-semibold font-mono tabular-nums mt-0.5">
                {analysis.runtimeBytes.toLocaleString()} B
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                EIP-170 limit: {analysis.eip170Pct}% of 24 KB
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14]">
              <div className="text-[11px] text-slate-500">Constructor Overhead</div>
              <div className="text-base font-semibold font-mono tabular-nums mt-0.5">
                {analysis.constructorOverheadBytes.toLocaleString()} B
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Init code minus runtime
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14]">
              <div className="text-[11px] text-slate-500">Opcode Profile</div>
              <div className="text-base font-semibold font-mono tabular-nums mt-0.5">
                {analysis.totalInstructions} ops
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {analysis.storageOps} SLOAD/SSTORE · {analysis.externalCallOps} calls
              </div>
            </div>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-blue-500" /> CBOR Metadata & Limit Health
              </span>
              <span className={analysis.cborDetected ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-500'}>
                {analysis.cborDetected ? 'Metadata embedded' : 'Stripped / None'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">{analysis.metadataHint}</p>
            {analysis.cborTrailerHex && (
              <div className="p-2 rounded bg-white dark:bg-[#11161F] font-mono text-[10px] break-all border border-slate-200 dark:border-slate-800">
                {analysis.cborTrailerHex}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] space-y-2">
              <div className="text-[11px] font-semibold">Risky Opcode Hits ({analysis.riskyOpcodes.length})</div>
              {analysis.riskyOpcodes.length === 0 ? (
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  No high-risk opcodes detected in runtime bytecode.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {analysis.riskyOpcodes.map((r) => (
                    <div key={r.opcode} className="flex items-start gap-2 text-[11px]">
                      {r.severity === 'Critical' || r.severity === 'High' ? (
                        <ShieldAlert className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-mono font-semibold">{r.opcode}</span> ×{r.count}{' '}
                        <span className="text-slate-500">· {r.reason}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] space-y-2">
              <div className="text-[11px] font-semibold">Top Opcodes Frequency</div>
              <div className="space-y-1">
                {analysis.histogram.slice(0, 6).map((h) => {
                  const max = analysis.histogram[0]?.count || 1;
                  const pct = Math.max(6, Math.round((h.count / max) * 100));
                  return (
                    <div key={h.opcode} className="flex items-center gap-2 text-[11px]">
                      <span className="font-mono w-20 shrink-0 text-slate-600 dark:text-slate-300">{h.opcode}</span>
                      <div className="flex-1 h-1.5 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-blue-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="font-mono tabular-nums w-8 text-right text-slate-500">{h.count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'hex' && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold">Creation Code (Initcode · {analysis.creationBytes.toLocaleString()} bytes)</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => copyText('creation', `0x${creationBytecode.replace(/^0x/i, '')}`)}
                  className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {copied === 'creation' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile(`${contractName}-creation.hex`, `0x${creationBytecode.replace(/^0x/i, '')}`)}
                  className="p-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Download creation bytecode"
                >
                  <Download className="w-3 h-3" />
                </button>
              </div>
            </div>
            <pre className="p-2.5 max-h-36 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] font-mono text-[10px] break-all whitespace-pre-wrap">
              0x{creationBytecode.replace(/^0x/i, '') || '—'}
            </pre>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold">Deployed Runtime Bytecode ({analysis.runtimeBytes.toLocaleString()} bytes)</span>
              <button
                type="button"
                onClick={() => copyText('runtime', `0x${runtimeBytecode.replace(/^0x/i, '')}`)}
                className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {copied === 'runtime' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                Copy
              </button>
            </div>
            <pre className="p-2.5 max-h-36 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] font-mono text-[10px] break-all whitespace-pre-wrap">
              0x{runtimeBytecode.replace(/^0x/i, '') || '—'}
            </pre>
          </div>

          {opcodes && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold">Compiler Opcodes Stream</span>
                <button
                  type="button"
                  onClick={() => copyText('ops', opcodes)}
                  className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {copied === 'ops' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  Copy
                </button>
              </div>
              <pre className="p-2.5 max-h-28 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] font-mono text-[10px] break-words whitespace-pre-wrap">
                {opcodes.slice(0, 1800)}
              </pre>
            </div>
          )}
        </div>
      )}

      {subTab === 'disasm' && (
        <div className="max-h-72 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-[11px] text-left font-mono">
            <thead className="sticky top-0 bg-slate-100 dark:bg-[#0F141D] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-1.5 px-3 font-medium">PC</th>
                <th className="py-1.5 px-3 font-medium">Byte</th>
                <th className="py-1.5 px-3 font-medium">Opcode</th>
                <th className="py-1.5 px-3 font-medium">Operand</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {analysis.disassembly.map((ins) => (
                <tr key={ins.pc} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="py-1 px-3 text-slate-500 tabular-nums">0x{ins.pc.toString(16).padStart(4, '0')}</td>
                  <td className="py-1 px-3 text-slate-400">0x{ins.byteHex}</td>
                  <td className="py-1 px-3 font-semibold text-blue-600 dark:text-blue-400">{ins.opcode}</td>
                  <td className="py-1 px-3 text-slate-600 dark:text-slate-300 break-all">{ins.operand ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'selectors' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
          {selectors.length === 0 ? (
            <div className="p-4 text-[11px] text-slate-500">No external function selectors found in artifact.</div>
          ) : (
            <table className="w-full text-[11px] text-left font-mono">
              <thead className="bg-slate-100 dark:bg-[#0F141D] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 px-3 font-medium">4-Byte Selector</th>
                  <th className="py-2 px-3 font-medium">Function Signature</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {selectors.map(([sig, sel]) => (
                  <tr key={sel}>
                    <td className="py-1.5 px-3 text-blue-600 dark:text-blue-400 font-semibold">0x{sel.replace(/^0x/, '')}</td>
                    <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300">{sig}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subTab === 'storage' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
          {storageItems.length === 0 ? (
            <div className="p-4 text-[11px] text-slate-500 flex items-center gap-2">
              <Database className="w-4 h-4 shrink-0" />
              Compile the contract with solc to inspect its exact storage slot layout.
            </div>
          ) : (
            <table className="w-full text-[11px] text-left font-mono">
              <thead className="bg-slate-100 dark:bg-[#0F141D] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 px-3 font-medium">Slot</th>
                  <th className="py-2 px-3 font-medium">Offset</th>
                  <th className="py-2 px-3 font-medium">Variable</th>
                  <th className="py-2 px-3 font-medium">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {storageItems.map((s) => (
                  <tr key={`${s.slot}-${s.offset}-${s.label}`}>
                    <td className="py-1.5 px-3 text-blue-600 dark:text-blue-400 font-semibold tabular-nums">{s.slot}</td>
                    <td className="py-1.5 px-3 tabular-nums text-slate-500">{s.offset}</td>
                    <td className="py-1.5 px-3 text-slate-900 dark:text-slate-100">{s.label}</td>
                    <td className="py-1.5 px-3 text-slate-500">{s.type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
