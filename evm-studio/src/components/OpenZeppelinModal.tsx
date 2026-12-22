import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Copy, FilePlus2, Search, X } from 'lucide-react';
import { fetchOpenZeppelinIndex, fetchOpenZeppelinSource } from '../lib/desktopBridge';

interface OzEntry {
  importPath: string;
  name: string;
  category: string;
  kind: 'standard' | 'upgradeable';
}

interface OzIndexPayload {
  version: string;
  total: number;
  standardCount: number;
  upgradeableCount: number;
  categories: string[];
  files: OzEntry[];
}

interface OpenZeppelinModalProps {
  open: boolean;
  onClose: () => void;
  onInsertImport: (importStatement: string) => void;
  onCopyToWorkspace: (name: string, content: string) => void;
}

export function OpenZeppelinModal({
  open,
  onClose,
  onInsertImport,
  onCopyToWorkspace,
}: OpenZeppelinModalProps) {
  const [index, setIndex] = useState<OzIndexPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'standard' | 'upgradeable'>('all');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [previewCode, setPreviewCode] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || index) return;
    setLoading(true);
    fetchOpenZeppelinIndex<OzIndexPayload>()
      .then((data) => {
        setIndex(data);
        const first = data.files.find((f) => f.importPath.endsWith('/token/ERC20/ERC20.sol')) ?? data.files[0];
        if (first) setSelectedPath(first.importPath);
      })
      .catch(() => setError('Could not load OpenZeppelin index from local engine.'))
      .finally(() => setLoading(false));
  }, [open, index]);

  useEffect(() => {
    if (!open || !selectedPath) return;
    setPreviewCode('Loading source...');
    fetchOpenZeppelinSource(selectedPath)
      .then((d) => setPreviewCode(typeof d?.content === 'string' ? d.content : '// Unable to load source'))
      .catch(() => setPreviewCode('// Failed to load source'));
  }, [open, selectedPath]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    if (!index) return [];
    const q = search.trim().toLowerCase();
    return index.files.filter((f) => {
      if (kindFilter !== 'all' && f.kind !== kindFilter) return false;
      if (catFilter !== 'all' && f.category !== catFilter) return false;
      if (!q) return true;
      return f.importPath.toLowerCase().includes(q) || f.name.toLowerCase().includes(q);
    });
  }, [index, kindFilter, catFilter, search]);

  if (!open) return null;

  const importStmt = selectedPath ? `import "${selectedPath}";` : '';

  const handleCopyImport = () => {
    if (!importStmt) return;
    navigator.clipboard?.writeText(importStmt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="OpenZeppelin Contracts Library"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl h-[82vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-blue-500" />
            <div>
              <h2 className="text-sm font-semibold">
                OpenZeppelin Contracts v{index?.version ?? '5.6.1'}
                {index && (
                  <span className="ml-2 text-[11px] font-mono font-normal text-emerald-600 dark:text-emerald-400">
                    {index.total} contracts installed offline ({index.standardCount} standard · {index.upgradeableCount} upgradeable)
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-500">
                Full official library bundled for offline compilation — includes v4 legacy import aliases (security/, Counters, SafeMath).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close OpenZeppelin library"
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F141D] shrink-0">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ERC20, ERC721, Ownable, AccessControl, Governor, UUPS..."
              aria-label="Search OpenZeppelin contracts"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
            />
          </div>
          <div className="flex items-center gap-1 p-0.5 rounded-md bg-slate-200/70 dark:bg-[#0B0E14] text-[11px]">
            {(['all', 'standard', 'upgradeable'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`px-2 py-1 rounded font-medium capitalize ${
                  kindFilter === k
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            aria-label="Filter OpenZeppelin category"
            className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
          >
            <option value="all">All categories</option>
            {index?.categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          <div className="md:col-span-5 border-r border-slate-200 dark:border-slate-800 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
            {loading && <div className="p-4 text-xs text-slate-500">Loading OpenZeppelin contracts...</div>}
            {error && <div className="p-4 text-xs text-red-500">{error}</div>}
            {!loading && filtered.length === 0 && (
              <div className="p-4 text-xs text-slate-500">No contracts match "{search}".</div>
            )}
            {filtered.map((f) => {
              const active = f.importPath === selectedPath;
              return (
                <button
                  key={f.importPath}
                  type="button"
                  onClick={() => setSelectedPath(f.importPath)}
                  className={`w-full text-left px-3.5 py-2 transition-colors ${
                    active
                      ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-medium font-mono">
                    <span className="truncate">{f.name}</span>
                    <span className="text-[10px] font-sans text-slate-500 shrink-0">{f.category}</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 truncate mt-0.5">{f.importPath}</div>
                </button>
              );
            })}
          </div>

          <div className="md:col-span-7 flex flex-col min-h-0 overflow-hidden bg-slate-50 dark:bg-[#0B0E14]">
            {selectedPath ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] shrink-0">
                  <span className="text-[11px] font-mono text-slate-700 dark:text-slate-300 truncate">{importStmt}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyImport}
                      className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      Copy Import
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onInsertImport(importStmt);
                        onClose();
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      Insert Import
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const fileName = selectedPath.split('/').pop() ?? 'OZContract.sol';
                        onCopyToWorkspace(fileName, previewCode);
                        onClose();
                      }}
                      className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                      title="Open copy in workspace"
                    >
                      <FilePlus2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <pre className="flex-1 overflow-auto p-4 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200">
                  {previewCode}
                </pre>
              </>
            ) : (
              <div className="p-6 text-xs text-slate-500">Select any OpenZeppelin contract to inspect its real source code.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
