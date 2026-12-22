import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Blocks,
  BookOpen,
  Code2,
  Columns2,
  FileCode2,
  FileDown,
  Hammer,
  LineChart,
  Monitor,
  Moon,
  Pickaxe,
  Rocket,
  RotateCcw,
  Search,
  ShieldCheck,
  Sun,
  Wrench,
} from 'lucide-react';
import type { ThemeMode, WorkspaceFile, WorkspaceView } from '../types/studio';

interface CommandItem {
  id: string;
  group: 'Actions' | 'Views' | 'Files';
  label: string;
  hint?: string;
  icon: typeof Hammer;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  files: WorkspaceFile[];
  theme: ThemeMode;
  onOpenFile: (fileId: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onCompile: () => void;
  onOpenDeployWizard: () => void;
  onMineBlock: () => void;
  onResetChain: () => void;
  onFlattenActive: () => void;
  onToggleTheme: () => void;
  onOpenOpenZeppelin: () => void;
}

export function CommandPalette({
  open,
  onClose,
  files,
  theme,
  onOpenFile,
  onNavigate,
  onCompile,
  onOpenDeployWizard,
  onMineBlock,
  onResetChain,
  onFlattenActive,
  onToggleTheme,
  onOpenOpenZeppelin,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo<CommandItem[]>(() => {
    const actions: CommandItem[] = [
      { id: 'act-compile', group: 'Actions', label: 'Compile Active Contract', hint: 'solc', icon: Hammer, run: onCompile },
      { id: 'act-deploy', group: 'Actions', label: 'Open Deploy Wizard', hint: 'deploy', icon: Rocket, run: onOpenDeployWizard },
      { id: 'act-oz', group: 'Actions', label: 'Browse OpenZeppelin Contracts (312)', hint: 'oz', icon: BookOpen, run: onOpenOpenZeppelin },
      { id: 'act-flatten', group: 'Actions', label: 'Download Flattened Solidity (.sol)', hint: 'verify', icon: FileDown, run: onFlattenActive },
      { id: 'act-mine', group: 'Actions', label: 'Mine Local Block', hint: 'anvil', icon: Pickaxe, run: onMineBlock },
      { id: 'act-theme', group: 'Actions', label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`, hint: 'theme', icon: theme === 'dark' ? Sun : Moon, run: onToggleTheme },
      { id: 'act-reset', group: 'Actions', label: 'Reset Blockchain', hint: 'reset', icon: RotateCcw, run: onResetChain },
    ];
    const views: CommandItem[] = [
      { id: 'view-ide', group: 'Views', label: 'Go to IDE Editor', icon: Code2, run: () => onNavigate('ide') },
      { id: 'view-split', group: 'Views', label: 'Go to Split Test (Original vs Test)', icon: Columns2, run: () => onNavigate('split') },
      { id: 'view-explorer', group: 'Views', label: 'Go to Blockchain Activity', icon: Blocks, run: () => onNavigate('explorer') },
      { id: 'view-auditor', group: 'Views', label: 'Go to Security Auditor', icon: ShieldCheck, run: () => onNavigate('auditor') },
      { id: 'view-analytics', group: 'Views', label: 'Go to Gas & Analytics', icon: LineChart, run: () => onNavigate('analytics') },
      { id: 'view-tools', group: 'Views', label: 'Go to ZK, MultiSig & ABI Tools', icon: Wrench, run: () => onNavigate('tools') },
      { id: 'view-desktop', group: 'Views', label: 'Go to Windows Desktop Export', icon: Monitor, run: () => onNavigate('desktop') },
    ];
    const fileItems: CommandItem[] = files.map((f) => ({
      id: `file-${f.id}`,
      group: 'Files',
      label: f.name,
      hint: f.folder,
      icon: FileCode2,
      run: () => {
        onOpenFile(f.id);
        onNavigate('ide');
      },
    }));
    return [...actions, ...views, ...fileItems];
  }, [files, theme, onCompile, onOpenDeployWizard, onOpenOpenZeppelin, onFlattenActive, onMineBlock, onToggleTheme, onResetChain, onNavigate, onOpenFile]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.hint?.toLowerCase().includes(q) ?? false),
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files, views, or run a command..."
            aria-label="Command palette search"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500">
            ESC
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No matching commands or files for "{query}".
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs transition-colors ${
                    selected
                      ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span className="truncate font-medium">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[10px] font-mono text-slate-500">
                    {item.hint && <span>{item.hint}</span>}
                    <span>{item.group}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
