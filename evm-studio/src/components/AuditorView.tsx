import { useState } from 'react';
import {
  AlertTriangle,
  Download,
  FlaskConical,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import type { AuditFinding, AuditReport, AuditSeverity } from '../types/studio';
import { exportAuditMarkdown } from '../lib/securityAuditor';
import { downloadTextFile } from '../lib/electronTemplates';

interface AuditorViewProps {
  report: AuditReport;
  onRescan: () => void;
  onApplyPatch: (finding: AuditFinding) => void;
  onGenerateTest: () => void;
  onOpenLineInIde: (line: number) => void;
}

const SEVERITY_ORDER: Array<'All' | AuditSeverity> = ['All', 'Critical', 'High', 'Medium', 'Low', 'Info', 'Gas'];

const SEVERITY_TEXT_COLOR: Record<AuditSeverity, string> = {
  Critical: 'text-red-600 dark:text-red-400',
  High: 'text-orange-600 dark:text-orange-400',
  Medium: 'text-amber-600 dark:text-amber-400',
  Low: 'text-blue-600 dark:text-blue-400',
  Info: 'text-slate-600 dark:text-slate-400',
  Gas: 'text-emerald-600 dark:text-emerald-400',
};

export function AuditorView({
  report,
  onRescan,
  onApplyPatch,
  onGenerateTest,
  onOpenLineInIde,
}: AuditorViewProps) {
  const [filter, setFilter] = useState<'All' | AuditSeverity>('All');

  const filtered = filter === 'All' ? report.findings : report.findings.filter((f) => f.severity === filter);

  const handleExport = () => {
    const md = exportAuditMarkdown(report);
    downloadTextFile(`${report.contractName}-audit-report.md`, md, 'text/markdown;charset=utf-8');
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-slate-50 dark:bg-[#0B0E14] p-5 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Smart Contract Security Auditor
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {report.file} · Offline SWC Registry, SmartBugs & Business Logic scanner (zero API key)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRescan}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11161F] hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Rescan
          </button>
          <button
            type="button"
            onClick={onGenerateTest}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11161F] hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            <FlaskConical className="w-3.5 h-3.5 text-blue-500" /> Generate Test Contract
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export Report
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Security Score</div>
          <div className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${report.metrics.securityScore >= 80 ? 'text-emerald-600 dark:text-emerald-400' : report.metrics.securityScore >= 50 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>
            {report.metrics.securityScore}/100
          </div>
          <div className="text-[11px] text-slate-500 mt-1">{report.summary.Critical} critical · {report.summary.High} high</div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Gas Efficiency</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">{report.metrics.gasEfficiencyScore}/100</div>
          <div className="text-[11px] text-slate-500 mt-1">{report.summary.Gas} optimization tip(s)</div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Maintainability</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">{report.metrics.maintainabilityIndex}/100</div>
          <div className="text-[11px] text-slate-500 mt-1">Complexity {report.metrics.complexity} · {report.metrics.functionCount} fns</div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F]">
          <div className="text-xs text-slate-500 dark:text-slate-400">NatSpec Coverage</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">{report.metrics.natSpecCoverage}%</div>
          <div className="text-[11px] text-slate-500 mt-1">{report.metrics.linesOfCode} LOC audited</div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-[#0B0E14] p-1 rounded-lg">
            {SEVERITY_ORDER.map((sev) => {
              const count = sev === 'All' ? report.findings.length : report.summary[sev];
              const active = filter === sev;
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setFilter(sev)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {sev} <span className="font-mono tabular-nums opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            SmartBugs Benchmark · {report.benchmarkComparison[1].ratePct}% recall
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {filtered.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto" />
              <div className="text-sm font-medium">No issues detected in this category</div>
              <p className="text-xs text-slate-500">Select another severity filter or scan another contract.</p>
            </div>
          ) : (
            filtered.map((f) => (
              <div key={f.id} className="p-4 space-y-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/20 transition-colors">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-semibold inline-flex items-center gap-1 ${SEVERITY_TEXT_COLOR[f.severity]}`}>
                        {f.severity === 'Critical' || f.severity === 'High' ? <ShieldAlert className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                        {f.severity}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-slate-500">{f.swcId}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500">{f.smartBugsCategory}</span>
                      {f.isBusinessLogic && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="text-blue-600 dark:text-blue-400 font-medium">Business Logic</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {f.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenLineInIde(f.line)}
                      className="px-2.5 py-1 text-[11px] font-mono rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Line {f.line}
                    </button>
                    {f.fixPatch && (
                      <button
                        type="button"
                        onClick={() => onApplyPatch(f)}
                        className="px-2.5 py-1 text-[11px] font-medium rounded bg-blue-600 text-white hover:bg-blue-700 flex items-center gap-1"
                      >
                        <Wand2 className="w-3 h-3" /> Apply Fix
                      </button>
                    )}
                  </div>
                </div>

                {f.codeSnippet && (
                  <pre className="p-2.5 rounded-md bg-slate-100 dark:bg-[#0B0E14] font-mono text-[11px] text-slate-800 dark:text-slate-200 overflow-x-auto">
                    {f.codeSnippet}
                  </pre>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
                  <div>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Explanation: </span>
                    <span className="text-slate-600 dark:text-slate-400">{f.description}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Remediation: </span>
                    <span className="text-slate-600 dark:text-slate-400">{f.recommendation}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-4 space-y-3">
        <h2 className="text-sm font-semibold">Security Benchmark Datasets</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 font-medium">Benchmark Suite</th>
                <th className="py-2 font-medium text-right">Detectors Covered</th>
                <th className="py-2 font-medium text-right">Detection Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {report.benchmarkComparison.map((row) => (
                <tr key={row.suite}>
                  <td className="py-2.5 font-medium">{row.suite}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums">{row.detected} / {row.total}</td>
                  <td className="py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">{row.ratePct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
