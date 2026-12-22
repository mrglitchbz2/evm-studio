export const ELECTRON_MAIN_CJS = `const { app, BrowserWindow, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');

// Lazy-loaded so the desktop window opens instantaneously (< 1s) with zero port and zero Express server.
let solcInstance = null;
function getSolc() {
  if (!solcInstance) {
    solcInstance = require('solc');
  }
  return solcInstance;
}

const VALID_EVM_VERSIONS = new Set([
  'cancun', 'shanghai', 'paris', 'london', 'berlin', 'istanbul', 'petersburg', 'constantinople',
]);

const OZ_PACKAGES = [
  { pkg: '@openzeppelin/contracts', dir: path.join(__dirname, 'node_modules', '@openzeppelin', 'contracts'), kind: 'standard' },
  { pkg: '@openzeppelin/contracts-upgradeable', dir: path.join(__dirname, 'node_modules', '@openzeppelin', 'contracts-upgradeable'), kind: 'upgradeable' },
];

const OZ_LEGACY_ALIASES = {
  '@openzeppelin/contracts/security/ReentrancyGuard.sol': '@openzeppelin/contracts/utils/ReentrancyGuard.sol',
  '@openzeppelin/contracts/security/Pausable.sol': '@openzeppelin/contracts/utils/Pausable.sol',
  '@openzeppelin/contracts/security/PullPayment.sol': '@openzeppelin/contracts/utils/ReentrancyGuard.sol',
  '@openzeppelin/contracts-upgradeable/security/PausableUpgradeable.sol': '@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol',
};

const OZ_SHIMS = {
  '@openzeppelin/contracts/utils/Counters.sol': \`// SPDX-License-Identifier: MIT
pragma solidity >=0.4.0 <0.9.1;
library Counters {
  struct Counter { uint256 _value; }
  function current(Counter storage c) internal view returns (uint256) { return c._value; }
  function increment(Counter storage c) internal { unchecked { c._value += 1; } }
  function decrement(Counter storage c) internal {
    uint256 v = c._value;
    require(v > 0, "Counter: decrement overflow");
    unchecked { c._value = v - 1; }
  }
  function reset(Counter storage c) internal { c._value = 0; }
}\`,
  '@openzeppelin/contracts/utils/math/SafeMath.sol': \`// SPDX-License-Identifier: MIT
pragma solidity >=0.4.0 <0.9.1;
library SafeMath {
  function add(uint256 a, uint256 b) internal pure returns (uint256) { return a + b; }
  function sub(uint256 a, uint256 b) internal pure returns (uint256) { return a - b; }
  function mul(uint256 a, uint256 b) internal pure returns (uint256) { return a * b; }
  function div(uint256 a, uint256 b) internal pure returns (uint256) { return a / b; }
  function mod(uint256 a, uint256 b) internal pure returns (uint256) { return a % b; }
}\`,
  'forge-std/Test.sol': \`// SPDX-License-Identifier: MIT
pragma solidity >=0.4.0 <0.9.1;
abstract contract Test {
  event AssertionPassed(string label);
  event AssertionFailed(string label);
  function assertTrue(bool ok, string memory err) internal { if (!ok) { emit AssertionFailed(err); revert(err); } emit AssertionPassed(err); }
  function assertEq(uint256 a, uint256 b, string memory err) internal { if (a != b) { emit AssertionFailed(err); revert(err); } emit AssertionPassed(err); }
  function assertEq(address a, address b, string memory err) internal { if (a != b) { emit AssertionFailed(err); revert(err); } emit AssertionPassed(err); }
}\`,
};

function normalizeSolidity(code) {
  return code
    .replace(/pragma\\s+solidity\\s+[^;]*0\\.[4-8]\\.\\d+[^;]*;/g, 'pragma solidity >=0.4.0 <0.9.1;')
    .replace(/pragma\\s+(?:experimental\\s+(?:ABIEncoderV2|SMTChecker)|abicoder\\s+v[12])\\s*;/gi, '// normalized for offline solc 0.9.0');
}

let ozIndexCache = null;
function getOpenZeppelinIndex() {
  if (ozIndexCache) return ozIndexCache;
  let version = '5.6.1';
  try {
    const pkgJson = JSON.parse(fs.readFileSync(path.join(OZ_PACKAGES[0].dir, 'package.json'), 'utf8'));
    if (pkgJson && pkgJson.version) version = String(pkgJson.version);
  } catch {}
  const files = [];
  const walk = (rootDir, currentDir, pkg, kind) => {
    if (!fs.existsSync(currentDir)) return;
    for (const ent of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const full = path.join(currentDir, ent.name);
      if (ent.isDirectory()) walk(rootDir, full, pkg, kind);
      else if (ent.name.endsWith('.sol')) {
        const rel = path.relative(rootDir, full).replace(/\\\\/g, '/');
        files.push({
          importPath: pkg + '/' + rel,
          name: ent.name,
          category: rel.includes('/') ? rel.split('/')[0] : 'root',
          kind,
        });
      }
    }
  };
  for (const entry of OZ_PACKAGES) walk(entry.dir, entry.dir, entry.pkg, entry.kind);
  files.sort((a, b) => a.importPath.localeCompare(b.importPath));
  ozIndexCache = {
    version,
    total: files.length,
    standardCount: files.filter((f) => f.kind === 'standard').length,
    upgradeableCount: files.filter((f) => f.kind === 'upgradeable').length,
    categories: Array.from(new Set(files.map((f) => f.category))).sort(),
    files,
  };
  return ozIndexCache;
}

function readOpenZeppelinSource(importPath, forCompile) {
  if (OZ_SHIMS[importPath]) return OZ_SHIMS[importPath];
  const aliasTarget = OZ_LEGACY_ALIASES[importPath];
  if (aliasTarget) {
    if (forCompile) return '// SPDX-License-Identifier: MIT\\npragma solidity >=0.4.0 <0.9.1;\\nimport "' + aliasTarget + '";\\n';
    return readOpenZeppelinSource(aliasTarget, false);
  }
  for (const entry of OZ_PACKAGES) {
    const prefix = entry.pkg + '/';
    if (importPath.startsWith(prefix)) {
      const rel = importPath.slice(prefix.length);
      if (!rel || rel.includes('..') || !rel.endsWith('.sol')) return null;
      const full = path.resolve(entry.dir, rel);
      if (!full.startsWith(entry.dir + path.sep)) return null;
      if (!fs.existsSync(full)) return null;
      const raw = fs.readFileSync(full, 'utf8');
      return forCompile ? normalizeSolidity(raw) : raw;
    }
  }
  return null;
}

function registerIpcHandlers() {
  ipcMain.handle('evm:compiler-info', () => {
    const oz = getOpenZeppelinIndex();
    return {
      version: '0.9.0+offline',
      openZeppelin: { version: oz.version, totalContracts: oz.total },
    };
  });

  ipcMain.handle('evm:oz-index', () => getOpenZeppelinIndex());

  ipcMain.handle('evm:oz-source', (_event, reqPath) => {
    const clean = typeof reqPath === 'string' ? reqPath.trim() : '';
    const content = clean ? readOpenZeppelinSource(clean, false) : null;
    if (content === null) return { error: 'OpenZeppelin file not found: ' + clean };
    return { path: clean, content };
  });

  ipcMain.handle('evm:compile', (_event, body) => {
    try {
      const {
        sources,
        requestedVersion,
        optimizerEnabled = true,
        optimizerRuns = 200,
        evmVersion = 'shanghai',
        viaIR = false,
        metadataHash = 'ipfs',
      } = body || {};

      if (!sources || typeof sources !== 'object' || Object.keys(sources).length === 0) {
        return { ok: false, status: 400, data: { error: 'No Solidity sources provided.' } };
      }

      const safeSources = {};
      const compatNotices = [];
      let totalSize = 0;
      for (const [rawKey, value] of Object.entries(sources)) {
        if (typeof rawKey !== 'string' || rawKey.includes('..')) continue;
        const orig = typeof value === 'string' ? value : value && value.content;
        if (typeof orig !== 'string') continue;
        totalSize += orig.length;
        if (totalSize > 2_000_000) {
          return { ok: false, status: 413, data: { error: 'Combined source size exceeds 2MB limit.' } };
        }
        const normalized = normalizeSolidity(orig);
        if (normalized !== orig) {
          compatNotices.push({
            severity: 'info',
            message: rawKey + ': Compiled with offline solc 0.9.0 compatibility mode' + (requestedVersion ? ' (target profile ' + requestedVersion + ').' : '.'),
            formattedMessage: rawKey + ': Compiled with offline solc 0.9.0 compatibility mode.',
            errorCode: 'COMPAT_090',
          });
        }
        safeSources[rawKey] = { content: normalized };
      }

      const selectedEvm = VALID_EVM_VERSIONS.has(evmVersion) ? evmVersion : 'cancun';
      const runs = Math.max(1, Math.min(1_000_000, Number(optimizerRuns) || 200));
      const allowedMeta = metadataHash === 'bzzr1' || metadataHash === 'none' ? metadataHash : 'ipfs';

      const standardInput = {
        language: 'Solidity',
        sources: safeSources,
        settings: {
          optimizer: { enabled: Boolean(optimizerEnabled), runs },
          evmVersion: selectedEvm,
          viaIR: Boolean(viaIR),
          metadata: { bytecodeHash: allowedMeta },
          outputSelection: {
            '*': {
              '*': [
                'abi', 'evm.bytecode.object', 'evm.bytecode.opcodes', 'evm.bytecode.sourceMap',
                'evm.deployedBytecode.object', 'evm.deployedBytecode.opcodes', 'evm.gasEstimates',
                'evm.methodIdentifiers', 'storageLayout', 'devdoc', 'userdoc', 'metadata',
              ],
              '': ['ast'],
            },
          },
        },
      };

      const solc = getSolc();
      const startedAt = Date.now();
      const rawOutput = solc.compile(JSON.stringify(standardInput), {
        import: (importPath) => {
          const norm = importPath.replace(/^\\.\\//, '');
          if (safeSources[importPath]) return { contents: safeSources[importPath].content };
          if (safeSources[norm]) return { contents: safeSources[norm].content };
          const ozSource = readOpenZeppelinSource(importPath, true);
          if (ozSource !== null) return { contents: ozSource };
          const baseName = path.basename(importPath);
          for (const [k, v] of Object.entries(safeSources)) {
            if (path.basename(k) === baseName) return { contents: v.content };
          }
          return { error: 'Source "' + importPath + '" not found in workspace or OpenZeppelin library.' };
        },
      });
      const durationMs = Date.now() - startedAt;
      const parsed = JSON.parse(rawOutput);
      const rawErrors = Array.isArray(parsed.errors) ? parsed.errors : [];
      const errors = [
        ...rawErrors.map((e) => {
          const m = String(e.formattedMessage || '').match(/:(\\d+):(\\d+):/);
          return { ...e, line: m ? Number(m[1]) : undefined, column: m ? Number(m[2]) : undefined };
        }),
        ...compatNotices,
      ];
      const contracts = [];
      if (parsed.contracts && typeof parsed.contracts === 'object') {
        for (const [fileName, fileContracts] of Object.entries(parsed.contracts)) {
          if (!fileContracts || typeof fileContracts !== 'object') continue;
          for (const [contractName, artifact] of Object.entries(fileContracts)) {
            const evm = artifact.evm || {};
            const bytecode = String((evm.bytecode && evm.bytecode.object) || '');
            const deployedBytecode = String((evm.deployedBytecode && evm.deployedBytecode.object) || '');
            const bytecodeSizeBytes = Math.floor(bytecode.length / 2);
            const deployedSizeBytes = Math.floor(deployedBytecode.length / 2);
            const opcodes = String((evm.bytecode && evm.bytecode.opcodes) || '');
            const deployedOpcodes = String((evm.deployedBytecode && evm.deployedBytecode.opcodes) || '');
            contracts.push({
              file: fileName,
              name: contractName,
              abi: Array.isArray(artifact.abi) ? artifact.abi : [],
              bytecode,
              deployedBytecode,
              bytecodeSizeBytes,
              deployedSizeBytes,
              methodIdentifiers: evm.methodIdentifiers || {},
              gasEstimates: evm.gasEstimates || null,
              opcodes,
              deployedOpcodes,
              opcodesPreview: (deployedOpcodes || opcodes).slice(0, 600),
              sourceMap: String((evm.bytecode && evm.bytecode.sourceMap) || ''),
              metadata: typeof artifact.metadata === 'string' ? artifact.metadata : '',
              storageLayout: artifact.storageLayout || null,
              devdoc: artifact.devdoc || null,
              userdoc: artifact.userdoc || null,
              overEip170Limit: deployedSizeBytes > 24576,
              overEip3860Limit: bytecodeSizeBytes > 49152,
            });
          }
        }
      }

      return {
        ok: true,
        status: 200,
        data: {
          success: !errors.some((e) => e.severity === 'error'),
          compilerVersion: solc.version(),
          requestedVersion: requestedVersion || solc.version().split('+')[0],
          evmVersion: selectedEvm,
          optimizerEnabled: Boolean(optimizerEnabled),
          optimizerRuns: runs,
          viaIR: Boolean(viaIR),
          metadataHash: allowedMeta,
          durationMs,
          errors,
          contracts,
        },
      };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        data: { error: err instanceof Error ? err.message : 'Compilation failed unexpectedly.' },
      };
    }
  });
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    title: 'EVM Studio — Desktop Edition',
    backgroundColor: '#0B0E14',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'dist', 'index.html'));

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;

export const ELECTRON_PRELOAD_CJS = `const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('evmStudioDesktop', {
  platform: process.platform,
  isDesktop: true,
  appVersion: '2.0.0',
  getCompilerInfo: () => ipcRenderer.invoke('evm:compiler-info'),
  compile: (payload) => ipcRenderer.invoke('evm:compile', payload),
  getOpenZeppelinIndex: () => ipcRenderer.invoke('evm:oz-index'),
  getOpenZeppelinSource: (importPath) => ipcRenderer.invoke('evm:oz-source', importPath),
});
`;

export const ELECTRON_BUILDER_JSON = `{
  "appId": "com.evmstudio.desktop",
  "productName": "EVM Studio",
  "asar": true,
  "compression": "maximum",
  "directories": {
    "output": "release"
  },
  "files": [
    "dist/**/*",
    "electron-main.cjs",
    "preload.cjs",
    "package.json",
    "node_modules/@openzeppelin/**/*",
    "node_modules/solc/**/*",
    "!node_modules/express/**/*",
    "!node_modules/dotenv/**/*",
    "!node_modules/@google/**/*",
    "!node_modules/vite/**/*",
    "!node_modules/monaco-editor/**/*",
    "!node_modules/ethers/**/*",
    "!node_modules/recharts/**/*",
    "!node_modules/lucide-react/**/*"
  ],
  "asarUnpack": [
    "node_modules/solc/**/*"
  ],
  "win": {
    "target": [
      {
        "target": "nsis",
        "arch": ["x64"]
      }
    ],
    "artifactName": "EVM-Studio-Setup-2.0.0.exe"
  },
  "nsis": {
    "oneClick": true,
    "perMachine": false,
    "allowToChangeInstallationDirectory": false,
    "createDesktopShortcut": true,
    "createStartMenuShortcut": true
  }
}
`;

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
