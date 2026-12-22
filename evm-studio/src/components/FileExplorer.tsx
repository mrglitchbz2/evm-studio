import React, { useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Download,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Lock,
  Trash2,
  Upload,
} from 'lucide-react';
import type { WorkspaceFile } from '../types/studio';
import { downloadTextFile } from '../lib/electronTemplates';

interface FileExplorerProps {
  files: WorkspaceFile[];
  folders: string[];
  activeFileId: string;
  onSelectFile: (id: string) => void;
  onCreateFile: (folder: string, name: string) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFile: (id: string) => void;
  onImportFiles: (items: Array<{ folder: string; name: string; content: string }>) => void;
  onOpenOpenZeppelin: () => void;
}

export function FileExplorer({
  files,
  folders,
  activeFileId,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onDeleteFile,
  onImportFiles,
  onOpenOpenZeppelin,
}: FileExplorerProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ contracts: true, tests: true });
  const [creating, setCreating] = useState<'file' | 'folder' | null>(null);
  const [newName, setNewName] = useState('');
  const [targetFolder, setTargetFolder] = useState('contracts');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allFolders = Array.from(new Set([...folders, ...files.map((f) => f.folder)])).sort();

  const toggleFolder = (folder: string) => {
    setExpanded((prev) => ({ ...prev, [folder]: !(prev[folder] ?? true) }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim().replace(/^\/+|\/+$/g, '');
    if (!cleaned) return;
    if (creating === 'folder') {
      onCreateFolder(cleaned);
      setExpanded((prev) => ({ ...prev, [cleaned]: true }));
    } else if (creating === 'file') {
      const fileName = cleaned.includes('.') ? cleaned : `${cleaned}.sol`;
      onCreateFile(targetFolder, fileName);
      setExpanded((prev) => ({ ...prev, [targetFolder]: true }));
    }
    setNewName('');
    setCreating(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    const imported: Array<{ folder: string; name: string; content: string }> = [];
    for (const file of Array.from(list)) {
      const content = await file.text();
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      if (rel && rel.includes('/')) {
        const parts = rel.split('/');
        const name = parts.pop()!;
        const folder = parts.slice(-1)[0] || 'contracts';
        imported.push({ folder, name, content });
      } else {
        imported.push({ folder: 'contracts', name: file.name, content });
      }
    }
    onImportFiles(imported);
    e.target.value = '';
  };

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#11161F] border-r border-slate-200 dark:border-slate-800/80 select-none">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-200 dark:border-slate-800/80">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tracking-wide">
          Workspace Files
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="New File"
            aria-label="Create new contract file"
            onClick={() => { setCreating('file'); setNewName(''); }}
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="New Folder"
            aria-label="Create new folder"
            onClick={() => { setCreating('folder'); setNewName(''); }}
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Import .sol files"
            aria-label="Import Solidity files"
            onClick={() => fileInputRef.current?.click()}
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".sol,.json,.md,.txt"
            onChange={handleFileUpload}
            className="hidden"
          />
        </div>
      </div>

      {creating && (
        <form onSubmit={handleSubmit} className="p-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E14] space-y-2">
          {creating === 'file' && (
            <select
              value={targetFolder}
              onChange={(e) => setTargetFolder(e.target.value)}
              aria-label="Target folder"
              className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              {allFolders.map((f) => (
                <option key={f} value={f}>{f}/</option>
              ))}
            </select>
          )}
          <input
            type="text"
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={creating === 'folder' ? 'Folder name...' : 'MyContract.sol'}
            aria-label={creating === 'folder' ? 'New folder name' : 'New file name'}
            className="w-full px-2 py-1.5 text-xs rounded border border-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none"
          />
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              className="flex-1 py-1 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setCreating(null)}
              className="px-2.5 py-1 text-xs rounded text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex-1 overflow-y-auto py-1.5">
        {allFolders.map((folder) => {
          const isOpen = expanded[folder] ?? true;
          const folderFiles = files.filter((f) => f.folder === folder);
          return (
            <div key={folder} className="mb-0.5">
              <button
                type="button"
                onClick={() => toggleFolder(folder)}
                className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
              >
                {isOpen ? <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />}
                {isOpen ? <FolderOpen className="w-3.5 h-3.5 shrink-0 text-blue-500" /> : <Folder className="w-3.5 h-3.5 shrink-0 text-blue-500" />}
                <span className="truncate">{folder}</span>
                <span className="ml-auto text-[11px] text-slate-400 tabular-nums">{folderFiles.length}</span>
              </button>

              {isOpen && (
                <div className="pl-4">
                  {folderFiles.map((file) => {
                    const active = file.id === activeFileId;
                    return (
                      <div
                        key={file.id}
                        className={`group flex items-center gap-1.5 pr-1.5 text-xs transition-colors ${
                          active
                            ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 font-medium'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectFile(file.id)}
                          className="flex-1 flex items-center gap-1.5 py-1.5 pl-3 text-left min-w-0"
                        >
                          <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-blue-500' : 'text-slate-400'}`} />
                          <span className="truncate">{file.name}</span>
                          {file.locked && <Lock className="w-3 h-3 shrink-0 text-amber-500" aria-label="Locked" />}
                        </button>
                        <button
                          type="button"
                          title={`Download ${file.name}`}
                          aria-label={`Download ${file.name}`}
                          onClick={() => downloadTextFile(file.name, file.content)}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-opacity"
                        >
                          <Download className="w-3 h-3" />
                        </button>
                        {files.length > 1 && (
                          <button
                            type="button"
                            title={`Delete ${file.name}`}
                            aria-label={`Delete ${file.name}`}
                            onClick={() => onDeleteFile(file.id)}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-red-500 transition-opacity"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800/80">
        <button
          type="button"
          onClick={onOpenOpenZeppelin}
          className="w-full px-3 py-2 text-left text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 flex items-center justify-between transition-colors"
        >
          <span className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            OpenZeppelin Library
          </span>
          <span className="font-mono text-[10px] opacity-80">v5.6.1</span>
        </button>
        <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800/60 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span>{files.length} files</span>
          <span>Local storage synced</span>
        </div>
      </div>
    </aside>
  );
}
