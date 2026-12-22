import { Download, Monitor, Package, Terminal, Zap } from 'lucide-react';
import {
  ELECTRON_BUILDER_JSON,
  ELECTRON_MAIN_CJS,
  ELECTRON_PRELOAD_CJS,
  downloadTextFile,
} from '../lib/electronTemplates';

export function DesktopExportView() {
  const files = [
    {
      name: 'electron-main.cjs',
      desc: 'Zero-port IPC main process — loads dist/index.html directly (<1s launch) and lazy-loads solc + all 312 OpenZeppelin contracts only on compile.',
      content: ELECTRON_MAIN_CJS,
    },
    {
      name: 'preload.cjs',
      desc: 'Context-isolated desktop bridge connecting compiler and OpenZeppelin browser straight over Electron IPC (no Express, no localhost port).',
      content: ELECTRON_PRELOAD_CJS,
    },
    {
      name: 'electron-builder.json',
      desc: 'Fast ASAR-packed Windows single-file EXE config (one-click NSIS installer for instant repeat launches).',
      content: ELECTRON_BUILDER_JSON,
    },
  ];

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-slate-50 dark:bg-[#0B0E14] p-5 space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Desktop Application Export (Fast Zero-Port Windows EXE)
          </h1>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Runs natively over Electron IPC with no localhost port, no Express server, and lazy-loaded solc so the window opens immediately.
        </p>
      </div>

      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
        <Zap className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          <strong>Fast Startup Design:</strong> Uses <code className="font-mono">asar: true</code> + one-click <code className="font-mono">nsis</code> installer instead of portable mode. Portable EXEs re-extract 120MB into <code className="font-mono">%TEMP%</code> on every launch, whereas the one-click EXE installs once and opens in under a second.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {files.map((f) => (
          <div key={f.name} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold font-mono">
                <Package className="w-4 h-4 text-blue-500" />
                {f.name}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{f.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => downloadTextFile(f.name, f.content)}
              className="w-full py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Download {f.name}
            </button>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Terminal className="w-4 h-4 text-blue-500" />
          Build Fast Single Windows EXE (PowerShell Ready)
        </div>
        <ol className="space-y-3 text-xs text-slate-700 dark:text-slate-300 list-decimal list-inside">
          <li>Download the 3 config files above into the root directory of this project.</li>
          <li>Install Electron & Electron Builder once in PowerShell:</li>
        </ol>
        <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto">
{`npm install
npm install --save-dev electron electron-builder`}
        </pre>
        <p className="text-xs text-slate-700 dark:text-slate-300">
          3. Point <code className="font-mono">package.json</code> to <code className="font-mono">electron-main.cjs</code>, build the app, and package your fast EXE (no <code className="font-mono">&amp;&amp;</code>, works on PowerShell 5.1 &amp; 7):
        </p>
        <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto">
{`node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));p.main='electron-main.cjs';fs.writeFileSync('package.json',JSON.stringify(p,null,2));"
npm run build
npx electron-builder --win nsis --x64 --config electron-builder.json`}
        </pre>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
          <Monitor className="w-4 h-4 shrink-0" />
          Output file: <code className="font-mono">release\EVM-Studio-Setup-2.0.0.exe</code> (zero-port, offline compiler + all 312 OpenZeppelin contracts included).
        </div>
      </div>
    </div>
  );
}
