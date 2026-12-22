import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Play, ShieldCheck, Unlock, Wand2 } from 'lucide-react';
import type { AuditReport, TestCaseResult, ThemeMode, WorkspaceFile } from '../types/studio';
import { SolidityEditor } from './SolidityEditor';
import { evaluateTestSuiteAgainstAudit } from '../lib/testGenerator';

interface SplitTestViewProps {
  originalFile: WorkspaceFile;
  testCode: string;
  onChangeTestCode: (code: string) => void;
  theme: ThemeMode;
  auditReport: AuditReport;
  onToggleOriginalLock: () => void;
  onRegenerateTest: () => void;
  onApplyTopFixes: () => void;
  onCompileBoth: () => Promise<void>;
}

export function SplitTestView({
  originalFile,
  testCode,
  onChangeTestCode,
  theme,
  auditReport,
  onToggleOriginalLock,
  onRegenerateTest,
  onApplyTopFixes,
  onCompileBoth,
}: SplitTestViewProps) {
  const [results, setResults] = useState<TestCaseResult[]>(() => evaluateTestSuiteAgainstAudit(auditReport));
  const [running, setRunning] = useState(false);

  const handleRunTests = () => {
    setRunning(true);
    setTimeout(() => {
      setResults(evaluateTestSuiteAgainstAudit(auditReport));
      setRunning(false);
    }, 250);
  };

  const vulnerableCount = results.filter((r) => r.status === 'vulnerable').length;

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-[#0B0E14] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F]">
        <div>
          <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Original vs Security Test Contract
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {originalFile.path} · Security Score {auditReport.metrics.securityScore}/100 · {auditReport.findings.length} audit findings
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRegenerateTest}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5 text-blue-500" /> Regenerate Test
          </button>
          <button
            type="button"
            onClick={onApplyTopFixes}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 flex items-center gap-1.5 whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Validate Fixes
          </button>
          <button
            type="button"
            onClick={onCompileBoth}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Compile Both
          </button>
          <button
            type="button"
            onClick={handleRunTests}
            disabled={running}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" /> {running ? 'Running...' : 'Run Test Suite'}
          </button>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="flex flex-col min-h-[260px]">
          <div className="flex items-center justify-between px-3 py-2 bg-slate-100 dark:bg-[#0F141D] border-b border-slate-200 dark:border-slate-800 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              Left · Original Contract ({originalFile.name})
            </span>
            <button
              type="button"
              onClick={onToggleOriginalLock}
              className="flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:underline"
            >
              {originalFile.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              {originalFile.locked ? 'Read-only locked' : 'Lock original'}
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <SolidityEditor
              value={originalFile.content}
              readOnly={originalFile.locked ?? true}
              theme={theme}
              filePath={`split-orig-${originalFile.path}`}
              findings={auditReport.findings}
            />
          </div>
        </div>

        <div className="flex flex-col min-h-[260px]">
          <div className="flex items-center justify-between px-3 py-2 bg-slate-100 dark:bg-[#0F141D] border-b border-slate-200 dark:border-slate-800 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              Right · Generated Security Test Contract (tests/{auditReport.contractName}.t.sol)
            </span>
            <span className="text-[11px] text-blue-600 dark:text-blue-400">Independent editable harness</span>
          </div>
          <div className="flex-1 min-h-0">
            <SolidityEditor
              value={testCode}
              onChange={onChangeTestCode}
              theme={theme}
              filePath={`tests/${auditReport.contractName}.t.sol`}
            />
          </div>
        </div>
      </div>

      <div className="h-44 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] flex flex-col shrink-0">
        <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200 dark:border-slate-800 text-xs">
          <span className="font-semibold">
            Test Suite Results · {results.length} test(s)
          </span>
          <span className={vulnerableCount > 0 ? 'text-red-500 font-medium' : 'text-emerald-500 font-medium'}>
            {vulnerableCount > 0 ? `${vulnerableCount} vulnerability check(s) flagged` : 'All security invariants passed'}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {results.map((r) => (
            <div key={r.name} className="flex items-center justify-between gap-4 px-4 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                {r.status === 'vulnerable' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                )}
                <span className="font-mono font-medium truncate">{r.name}</span>
                <span className="text-slate-500 dark:text-slate-400 truncate hidden sm:inline">· {r.targetIssue}</span>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <span className="text-[11px] font-mono tabular-nums text-slate-500">{r.gasUsed.toLocaleString()} gas</span>
                <span className={`text-[11px] font-semibold uppercase ${r.status === 'vulnerable' ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {r.status === 'vulnerable' ? 'Flagged' : 'Pass'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
