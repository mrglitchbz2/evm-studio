import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Maximize2, Minimize2, Terminal, Trash2 } from 'lucide-react';
import type { CompilationResult, DoctorDiagnostic, StudioLog } from '../types/studio';
import { BytecodeInspector } from './BytecodeInspector';

type TermTab = 'terminal' | 'problems' | 'bytecode';

interface TerminalPanelProps {
  logs: StudioLog[];
  onClearLogs: () => void;
  onRunCommand: (cmd: string) => void;
  isCompiling: boolean;
  doctorDiagnostics: DoctorDiagnostic[];
  compilation: CompilationResult | null;
  activeContractName: string;
  onJumpToLine: (line: number) => void;
}

export function TerminalPanel({
  logs,
  onClearLogs,
  onRunCommand,
  isCompiling,
  doctorDiagnostics,
  compilation,
  activeContractName,
  onJumpToLine,
}: TerminalPanelProps) {
  const [tab, setTab] = useState<TermTab>('terminal');
  const [cmdInput, setCmdInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [expanded, setExpanded] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (tab === 'terminal') {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [logs.length, tab]);

  const activeArtifact =
    compilation?.contracts.find((c) => c.name === activeContractName) ??
    compilation?.contracts[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cmdInput.trim();
    if (!cleaned) return;
    setHistory((prev) => [cleaned, ...prev.slice(0, 39)]);
    setHistoryIdx(-1);
    onRunCommand(cleaned);
    setCmdInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' && history.length > 0) {
      e.preventDefault();
      const next = Math.min(history.length - 1, historyIdx + 1);
      setHistoryIdx(next);
      setCmdInput(history[next]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = historyIdx - 1;
      if (next < 0) {
        setHistoryIdx(-1);
        setCmdInput('');
      } else {
        setHistoryIdx(next);
        setCmdInput(history[next]);
      }
    }
  };

  return (
    <div className={`${expanded ? 'h-96' : 'h-52'} shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141D] flex flex-col transition-all`}>
      <div className="flex items-center justify-between px-3 border-b border-slate-200 dark:border-slate-800 text-[11px] shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('terminal')}
            className={`px-2.5 py-1.5 font-medium border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              tab === 'terminal'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Terminal & Activity ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('problems')}
            className={`px-2.5 py-1.5 font-medium border-b-2 transition-colors whitespace-nowrap ${
              tab === 'problems'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Problems ({doctorDiagnostics.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('bytecode')}
            className={`px-2.5 py-1.5 font-medium border-b-2 transition-colors whitespace-nowrap ${
              tab === 'bytecode'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Bytecode Analysis
          </button>
        </div>

        <div className="flex items-center gap-3">
          {isCompiling && (
            <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400">
              Compiling...
            </span>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 flex items-center gap-1"
            aria-label={expanded ? 'Collapse terminal panel' : 'Expand terminal panel'}
            title={expanded ? 'Collapse panel' : 'Expand panel'}
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={onClearLogs}
            className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 flex items-center gap-1"
            aria-label="Clear terminal logs"
          >
            <Trash2 className="w-3 h-3" /> Clear
          </button>
        </div>
      </div>

      {tab === 'terminal' && (
        <>
          <div className="flex-1 overflow-y-auto px-3 py-2 font-mono text-[11px] space-y-1">
            {logs.length === 0 ? (
              <div className="text-slate-400">
                Terminal ready. Type <span className="text-blue-500">help</span> for commands (compile, audit, deploy, mine, accounts, blocks, status).
              </div>
            ) : (
              [...logs].reverse().map((log) => (
                <div key={log.id} className="flex items-start gap-2 leading-snug">
                  <span className="text-slate-400 shrink-0 tabular-nums">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour12: false })}
                  </span>
                  <span
                    className={`shrink-0 w-16 font-semibold ${
                      log.level === 'error'
                        ? 'text-red-500'
                        : log.level === 'warning'
                          ? 'text-amber-500'
                          : log.level === 'success'
                            ? 'text-emerald-500'
                            : 'text-blue-500'
                    }`}
                  >
                    [{log.source}]
                  </span>
                  <span className="text-slate-700 dark:text-slate-300 break-words flex-1">
                    {log.message}
                  </span>
                  {log.line && (
                    <button
                      type="button"
                      onClick={() => onJumpToLine(log.line!)}
                      className="text-blue-500 hover:underline shrink-0"
                    >
                      :{log.line}
                    </button>
                  )}
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-1.5 px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] shrink-0"
          >
            <ChevronRight className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <input
              type="text"
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="evm-studio > help | compile | audit | deploy | flatten | gas | doctor | solc | mine | status"
              aria-label="Interactive terminal command input"
              className="flex-1 bg-transparent text-[11px] font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
          </form>
        </>
      )}

      {tab === 'problems' && (
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1 text-xs">
          {doctorDiagnostics.length === 0 ? (
            <div className="text-emerald-600 dark:text-emerald-400 text-[11px] font-mono">
              No syntax, spelling, or marker problems detected.
            </div>
          ) : (
            doctorDiagnostics.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onJumpToLine(d.line)}
                className="w-full text-left flex items-center gap-2.5 py-1 px-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800/50 text-[11px]"
              >
                <span className={`font-semibold uppercase w-14 shrink-0 ${d.severity === 'error' ? 'text-red-500' : 'text-amber-500'}`}>
                  {d.severity}
                </span>
                <span className="font-mono text-slate-500 w-12 shrink-0">L{d.line}:{d.column}</span>
                <span className="text-slate-700 dark:text-slate-300 truncate">{d.message}</span>
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'bytecode' && (
        <div className="flex-1 overflow-y-auto p-3">
          {activeArtifact ? (
            <BytecodeInspector
              compact
              contractName={activeArtifact.name}
              creationBytecode={activeArtifact.bytecode}
              runtimeBytecode={activeArtifact.deployedBytecode}
              opcodes={activeArtifact.deployedOpcodes || activeArtifact.opcodes}
              methodIdentifiers={activeArtifact.methodIdentifiers}
              storageLayout={activeArtifact.storageLayout}
              compilerVersion={compilation?.compilerVersion.split('+')[0]}
              evmVersion={compilation?.evmVersion}
            />
          ) : (
            <div className="text-[11px] text-slate-500 font-mono">
              Compile a contract first to inspect creation bytecode, runtime code, disassembly, risky opcodes, selectors, and storage layout.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
