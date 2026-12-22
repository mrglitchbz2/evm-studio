import express from 'express';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface SolcModule {
  version(): string;
  compile(input: string, callbacks?: { import?: (path: string) => { contents?: string; error?: string } }): string;
}

let solcInstance: SolcModule | null = null;
function getSolc(): SolcModule {
  if (!solcInstance) {
    solcInstance = require('solc') as SolcModule;
  }
  return solcInstance;
}

const VALID_EVM_VERSIONS = new Set([
  'cancun',
  'shanghai',
  'paris',
  'london',
  'berlin',
  'istanbul',
  'petersburg',
  'constantinople',
]);

const OZ_PACKAGES = [
  { pkg: '@openzeppelin/contracts', dir: path.resolve(__dirname, 'node_modules', '@openzeppelin', 'contracts'), kind: 'standard' as const },
  { pkg: '@openzeppelin/contracts-upgradeable', dir: path.resolve(__dirname, 'node_modules', '@openzeppelin', 'contracts-upgradeable'), kind: 'upgradeable' as const },
];

const OZ_LEGACY_ALIASES: Record<string, string> = {
  '@openzeppelin/contracts/security/ReentrancyGuard.sol': '@openzeppelin/contracts/utils/ReentrancyGuard.sol',
  '@openzeppelin/contracts/security/Pausable.sol': '@openzeppelin/contracts/utils/Pausable.sol',
  '@openzeppelin/contracts/security/PullPayment.sol': '@openzeppelin/contracts/utils/ReentrancyGuard.sol',
  '@openzeppelin/contracts-upgradeable/security/PausableUpgradeable.sol': '@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol',
};

const OZ_SHIMS: Record<string, string> = {
  '@openzeppelin/contracts/utils/Counters.sol': `// SPDX-License-Identifier: MIT
pragma solidity >=0.4.0 <0.9.1;
library Counters {
    struct Counter { uint256 _value; }
    function current(Counter storage counter) internal view returns (uint256) { return counter._value; }
    function increment(Counter storage counter) internal { unchecked { counter._value += 1; } }
    function decrement(Counter storage counter) internal {
        uint256 value = counter._value;
        require(value > 0, "Counter: decrement overflow");
        unchecked { counter._value = value - 1; }
    }
    function reset(Counter storage counter) internal { counter._value = 0; }
}`,
  '@openzeppelin/contracts/utils/math/SafeMath.sol': `// SPDX-License-Identifier: MIT
pragma solidity >=0.4.0 <0.9.1;
library SafeMath {
    function add(uint256 a, uint256 b) internal pure returns (uint256) { return a + b; }
    function sub(uint256 a, uint256 b) internal pure returns (uint256) { return a - b; }
    function mul(uint256 a, uint256 b) internal pure returns (uint256) { return a * b; }
    function div(uint256 a, uint256 b) internal pure returns (uint256) { return a / b; }
    function mod(uint256 a, uint256 b) internal pure returns (uint256) { return a % b; }
}`,
  'forge-std/Test.sol': `// SPDX-License-Identifier: MIT
pragma solidity >=0.4.0 <0.9.1;
abstract contract Test {
    event AssertionPassed(string label);
    event AssertionFailed(string label);
    function assertTrue(bool condition, string memory err) internal {
        if (!condition) {
            emit AssertionFailed(err);
            revert(err);
        }
        emit AssertionPassed(err);
    }
    function assertEq(uint256 a, uint256 b, string memory err) internal {
        if (a != b) {
            emit AssertionFailed(err);
            revert(err);
        }
        emit AssertionPassed(err);
    }
    function assertEq(address a, address b, string memory err) internal {
        if (a != b) {
            emit AssertionFailed(err);
            revert(err);
        }
        emit AssertionPassed(err);
    }
}`,
};

function normalizeSolidityForOfflineCompiler(code: string): string {
  return code
    .replace(/pragma\s+solidity\s+[^;]*0\.[4-8]\.\d+[^;]*;/g, 'pragma solidity >=0.4.0 <0.9.1;')
    .replace(
      /pragma\s+(?:experimental\s+(?:ABIEncoderV2|SMTChecker)|abicoder\s+v[12])\s*;/gi,
      '// normalized for offline solc 0.9.0 compatibility',
    );
}

interface OzFileEntry {
  importPath: string;
  name: string;
  category: string;
  kind: 'standard' | 'upgradeable';
}

let ozIndexCache: { version: string; files: OzFileEntry[] } | null = null;
function getOpenZeppelinIndex(): { version: string; files: OzFileEntry[] } {
  if (ozIndexCache) return ozIndexCache;
  let version = '5.6.1';
  try {
    const pkgJson = JSON.parse(fs.readFileSync(path.join(OZ_PACKAGES[0].dir, 'package.json'), 'utf8'));
    if (pkgJson?.version) version = String(pkgJson.version);
  } catch {
    // keep default label
  }
  const files: OzFileEntry[] = [];
  const walk = (rootDir: string, currentDir: string, pkg: string, kind: 'standard' | 'upgradeable') => {
    if (!fs.existsSync(currentDir)) return;
    for (const ent of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const full = path.join(currentDir, ent.name);
      if (ent.isDirectory()) {
        walk(rootDir, full, pkg, kind);
      } else if (ent.name.endsWith('.sol')) {
        const rel = path.relative(rootDir, full).replace(/\\/g, '/');
        const category = rel.includes('/') ? rel.split('/')[0] : 'root';
        files.push({
          importPath: `${pkg}/${rel}`,
          name: ent.name,
          category,
          kind,
        });
      }
    }
  };
  for (const entry of OZ_PACKAGES) {
    walk(entry.dir, entry.dir, entry.pkg, entry.kind);
  }
  files.sort((a, b) => a.importPath.localeCompare(b.importPath));
  ozIndexCache = { version, files };
  return ozIndexCache;
}

function readOpenZeppelinSource(importPath: string, forCompile: boolean): string | null {
  if (OZ_SHIMS[importPath]) return OZ_SHIMS[importPath];
  const aliasTarget = OZ_LEGACY_ALIASES[importPath];
  if (aliasTarget) {
    if (forCompile) {
      return `// SPDX-License-Identifier: MIT\npragma solidity >=0.4.0 <0.9.1;\nimport "${aliasTarget}";\n`;
    }
    return readOpenZeppelinSource(aliasTarget, false);
  }

  for (const entry of OZ_PACKAGES) {
    const prefix = `${entry.pkg}/`;
    if (importPath.startsWith(prefix)) {
      const rel = importPath.slice(prefix.length);
      if (!rel || rel.includes('..') || !rel.endsWith('.sol')) return null;
      const full = path.resolve(entry.dir, rel);
      if (!full.startsWith(entry.dir + path.sep)) return null;
      if (!fs.existsSync(full)) return null;
      const raw = fs.readFileSync(full, 'utf8');
      return forCompile ? normalizeSolidityForOfflineCompiler(raw) : raw;
    }
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/compiler-info', (_req, res) => {
    try {
      const solc = getSolc();
      const oz = getOpenZeppelinIndex();
      res.json({
        version: solc.version(),
        supportedEvmVersions: Array.from(VALID_EVM_VERSIONS),
        engine: 'solc-js',
        offline: true,
        openZeppelin: { version: oz.version, totalContracts: oz.files.length },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Compiler unavailable' });
    }
  });

  app.get('/api/openzeppelin-index', (_req, res) => {
    try {
      const index = getOpenZeppelinIndex();
      const categories = Array.from(new Set(index.files.map((f) => f.category))).sort();
      res.json({
        version: index.version,
        total: index.files.length,
        standardCount: index.files.filter((f) => f.kind === 'standard').length,
        upgradeableCount: index.files.filter((f) => f.kind === 'upgradeable').length,
        categories,
        files: index.files,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'OpenZeppelin index unavailable' });
    }
  });

  app.get('/api/openzeppelin-source', (req, res) => {
    const reqPath = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    if (!reqPath) return res.status(400).json({ error: 'Missing path parameter.' });
    const content = readOpenZeppelinSource(reqPath, false);
    if (content === null) return res.status(404).json({ error: `OpenZeppelin file not found: ${reqPath}` });
    res.json({ path: reqPath, content });
  });

  app.post('/api/compile', (req, res) => {
    try {
      const {
        sources,
        targetFile,
        requestedVersion,
        optimizerEnabled = true,
        optimizerRuns = 200,
        evmVersion = 'shanghai',
        viaIR = false,
        metadataHash = 'ipfs',
      } = req.body ?? {};

      if (!sources || typeof sources !== 'object' || Object.keys(sources).length === 0) {
        return res.status(400).json({ error: 'No Solidity sources provided.' });
      }

      const safeSources: Record<string, { content: string }> = {};
      const compatNotices: Array<{ severity: string; message: string; formattedMessage: string; errorCode: string }> = [];
      let totalSize = 0;
      for (const [rawKey, value] of Object.entries(sources)) {
        if (typeof rawKey !== 'string' || rawKey.includes('..')) continue;
        let content = typeof value === 'string' ? value : (value as { content?: string })?.content;
        if (typeof content !== 'string') continue;
        totalSize += content.length;
        if (totalSize > 2_000_000) {
          return res.status(413).json({ error: 'Combined source size exceeds 2MB limit.' });
        }
        // Enable real bytecode compilation for 0.4.x–0.8.x pragmas & removed legacy pragmas on offline solc 0.9.0
        const origContent = content;
        content = content
          .replace(
            /pragma\s+solidity\s+[^;]*0\.[4-8]\.\d+[^;]*;/g,
            'pragma solidity >=0.4.0 <0.9.1;',
          )
          .replace(
            /pragma\s+(?:experimental\s+(?:ABIEncoderV2|SMTChecker)|abicoder\s+v[12])\s*;/gi,
            '// normalized for offline solc 0.9.0 compatibility',
          );
        if (content !== origContent) {
          compatNotices.push({
            severity: 'info',
            message: `${rawKey}: Compiled with offline solc 0.9.0 compatibility mode${requestedVersion ? ` (target profile ${requestedVersion})` : ''}.`,
            formattedMessage: `${rawKey}: Compiled with offline solc 0.9.0 compatibility mode.`,
            errorCode: 'COMPAT_090',
          });
        }
        safeSources[rawKey] = { content };
      }

      if (Object.keys(safeSources).length === 0) {
        return res.status(400).json({ error: 'No valid Solidity source files found.' });
      }

      const selectedEvm = typeof evmVersion === 'string' && VALID_EVM_VERSIONS.has(evmVersion)
        ? evmVersion
        : 'cancun';

      const runs = Math.max(1, Math.min(1_000_000, Number(optimizerRuns) || 200));
      const allowedMeta = metadataHash === 'bzzr1' || metadataHash === 'none' ? metadataHash : 'ipfs';

      const standardInput = {
        language: 'Solidity',
        sources: safeSources,
        settings: {
          optimizer: {
            enabled: Boolean(optimizerEnabled),
            runs,
          },
          evmVersion: selectedEvm,
          viaIR: Boolean(viaIR),
          metadata: {
            bytecodeHash: allowedMeta,
          },
          outputSelection: {
            '*': {
              '*': [
                'abi',
                'evm.bytecode.object',
                'evm.bytecode.opcodes',
                'evm.bytecode.sourceMap',
                'evm.deployedBytecode.object',
                'evm.deployedBytecode.opcodes',
                'evm.gasEstimates',
                'evm.methodIdentifiers',
                'storageLayout',
                'devdoc',
                'userdoc',
                'metadata',
              ],
              '': ['ast'],
            },
          },
        },
      };

      const solc = getSolc();
      const startedAt = Date.now();
      const rawOutput = solc.compile(JSON.stringify(standardInput), {
        import: (importPath: string) => {
          const normalized = importPath.replace(/^\.\//, '');
          if (safeSources[importPath]) return { contents: safeSources[importPath].content };
          if (safeSources[normalized]) return { contents: safeSources[normalized].content };
          const ozSource = readOpenZeppelinSource(importPath, true);
          if (ozSource !== null) return { contents: ozSource };
          const baseName = path.basename(importPath);
          for (const [k, v] of Object.entries(safeSources)) {
            if (path.basename(k) === baseName) return { contents: v.content };
          }
          return { error: `Source "${importPath}" not found in workspace or OpenZeppelin library.` };
        },
      });
      const durationMs = Date.now() - startedAt;

      const parsed = JSON.parse(rawOutput);
      const rawErrors = Array.isArray(parsed.errors) ? parsed.errors : [];
      const errors = [
        ...rawErrors.map((e: { severity?: string; message?: string; formattedMessage?: string; errorCode?: string; sourceLocation?: { file: string; start: number; end: number } }) => {
          const lineMatch = String(e.formattedMessage ?? '').match(/:(\d+):(\d+):/);
          return {
            ...e,
            line: lineMatch ? Number(lineMatch[1]) : undefined,
            column: lineMatch ? Number(lineMatch[2]) : undefined,
          };
        }),
        ...compatNotices,
      ];
      const compiledContracts: Array<Record<string, unknown>> = [];

      if (parsed.contracts && typeof parsed.contracts === 'object') {
        for (const [fileName, fileContracts] of Object.entries(parsed.contracts)) {
          if (targetFile && fileName !== targetFile && Object.keys(parsed.contracts).length > 1) {
            // Include all workspace contracts so imports & test contracts work
          }
          if (!fileContracts || typeof fileContracts !== 'object') continue;
          for (const [contractName, artifact] of Object.entries(fileContracts as Record<string, Record<string, unknown>>)) {
            const evm = (artifact.evm ?? {}) as Record<string, Record<string, unknown>>;
            const bytecode = String(evm?.bytecode?.object ?? '');
            const deployedBytecode = String(evm?.deployedBytecode?.object ?? '');
            const bytecodeSizeBytes = Math.floor(bytecode.length / 2);
            const deployedSizeBytes = Math.floor(deployedBytecode.length / 2);
            const opcodes = String(evm?.bytecode?.opcodes ?? '');
            const deployedOpcodes = String(evm?.deployedBytecode?.opcodes ?? '');
            compiledContracts.push({
              file: fileName,
              name: contractName,
              abi: Array.isArray(artifact.abi) ? artifact.abi : [],
              bytecode,
              deployedBytecode,
              bytecodeSizeBytes,
              deployedSizeBytes,
              methodIdentifiers: (evm?.methodIdentifiers ?? {}) as Record<string, string>,
              gasEstimates: evm?.gasEstimates ?? null,
              opcodes,
              deployedOpcodes,
              opcodesPreview: (deployedOpcodes || opcodes).slice(0, 600),
              sourceMap: String(evm?.bytecode?.sourceMap ?? ''),
              metadata: typeof artifact.metadata === 'string' ? artifact.metadata : '',
              storageLayout: (artifact.storageLayout ?? null) as Record<string, unknown> | null,
              devdoc: (artifact.devdoc ?? null) as Record<string, unknown> | null,
              userdoc: (artifact.userdoc ?? null) as Record<string, unknown> | null,
              overEip170Limit: deployedSizeBytes > 24576,
              overEip3860Limit: bytecodeSizeBytes > 49152,
            });
          }
        }
      }

      res.json({
        success: !errors.some((e: { severity?: string }) => e.severity === 'error'),
        compilerVersion: solc.version(),
        requestedVersion: requestedVersion || solc.version().split('+')[0],
        evmVersion: selectedEvm,
        optimizerEnabled: Boolean(optimizerEnabled),
        optimizerRuns: runs,
        viaIR: Boolean(viaIR),
        metadataHash: allowedMeta,
        durationMs,
        errors,
        contracts: compiledContracts,
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: err instanceof Error ? err.message : 'Compilation failed unexpectedly.',
        errors: [],
        contracts: [],
      });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'EVM Studio Backend' });
  });

  const isProd = process.env.NODE_ENV === 'production' || fs.existsSync(path.resolve(__dirname, 'dist', 'index.html'));

  if (isProd && process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EVM Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EVM Studio server:', err);
  process.exit(1);
});
