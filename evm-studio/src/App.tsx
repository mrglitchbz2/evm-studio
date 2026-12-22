import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Blocks,
  Code2,
  Columns2,
  Monitor,
  Moon,
  Rocket,
  Search,
  ShieldCheck,
  Sun,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AuditFinding,
  CompilationResult,
  DoctorDiagnostic,
  GasAlertRule,
  RightPanelTab,
  StudioLog,
  ThemeMode,
  WorkspaceFile,
  WorkspaceView,
} from './types/studio';
import { SEED_FILES, SEED_NETWORKS } from './data/seedWorkspace';
import { getTranslations } from './lib/i18n';
import { runSecurityAudit } from './lib/securityAuditor';
import { applyAllSpellingFixes, applyDoctorFix, runCodeDoctor } from './lib/codeDoctor';
import { applyAuditFindingPatch, generateTestContract, refactorContract } from './lib/testGenerator';
import {
  confirmAndMaybeExecuteMultisig,
  createMultisigProposal,
  deployContractOnChain,
  executeContractCall,
  mineEmptyBlock,
  mineGenesisAndSeedChain,
  sendNativeTransfer,
  shortenHex,
  type EvmChainState,
} from './lib/localEvm';
import { FileExplorer } from './components/FileExplorer';
import { SolidityEditor } from './components/SolidityEditor';
import { RightWorkbench } from './components/RightWorkbench';
import { TerminalPanel } from './components/TerminalPanel';
import { SplitTestView } from './components/SplitTestView';
import { ExplorerView } from './components/ExplorerView';
import { AuditorView } from './components/AuditorView';
import { AnalyticsView } from './components/AnalyticsView';
import { ToolsView } from './components/ToolsView';
import { DesktopExportView } from './components/DesktopExportView';
import { resolveAutoEvmVersion, SOLIDITY_VERSIONS } from './lib/solidityVersions';
import { estimateDeploymentGas, flattenSoliditySources } from './lib/solidityUtils';
import { downloadTextFile } from './lib/electronTemplates';
import { DeployWizardModal } from './components/DeployWizardModal';
import { CommandPalette } from './components/CommandPalette';
import { OpenZeppelinModal } from './components/OpenZeppelinModal';
import { compileWithEngine, fetchCompilerInfo } from './lib/desktopBridge';

const STORAGE_KEY_FILES = 'evm-studio-files-v1';
const STORAGE_KEY_THEME = 'evm-studio-theme-v1';

function loadInitialFiles(): WorkspaceFile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FILES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage parse error
  }
  return SEED_FILES;
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_THEME);
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  });

  const [activeView, setActiveView] = useState<WorkspaceView>('ide');
  const [rightTab, setRightTab] = useState<RightPanelTab>('compiler');
  const [mobileIdePane, setMobileIdePane] = useState<'editor' | 'files' | 'tools'>('editor');
  const [files, setFiles] = useState<WorkspaceFile[]>(loadInitialFiles);
  const [extraFolders, setExtraFolders] = useState<string[]>(['contracts', 'tests']);
  const [openTabIds, setOpenTabIds] = useState<string[]>(() => [loadInitialFiles()[0].id]);
  const [activeFileId, setActiveFileId] = useState<string>(() => loadInitialFiles()[0].id);

  const [selectedNetworkId, setSelectedNetworkId] = useState<string>(SEED_NETWORKS[0].id);
  const [selectedAccountIndex, setSelectedAccountIndex] = useState<number>(0);
  const [chain, setChain] = useState<EvmChainState>(() => mineGenesisAndSeedChain(31337));

  const [compilerVersion, setCompilerVersion] = useState<string>('0.9.0');
  const [selectedSolidityVersion, setSelectedSolidityVersion] = useState<string>('0.9.0');
  const [optimizerEnabled, setOptimizerEnabled] = useState<boolean>(true);
  const [optimizerRuns, setOptimizerRuns] = useState<number>(200);
  const [viaIR, setViaIR] = useState<boolean>(false);
  const [autoCompile, setAutoCompile] = useState<boolean>(false);
  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [compilation, setCompilation] = useState<CompilationResult | null>(null);

  const [splitTestCode, setSplitTestCode] = useState<string>('');
  const [jumpToLine, setJumpToLine] = useState<{ line: number; nonce: number } | null>(null);
  const [wizardOpen, setWizardOpen] = useState<boolean>(false);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [ozOpen, setOzOpen] = useState<boolean>(false);
  const [consoleOpen, setConsoleOpen] = useState<boolean>(true);
  const [notifOpen, setNotifOpen] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<Array<{ id: string; text: string; time: number }>>([
    { id: 'n-1', text: 'Local EVM chain initialized with 6 funded wallets, StudioToken (ERC-20), and StudioNFT (ERC-721).', time: Date.now() - 10_000 },
    { id: 'n-2', text: 'Low gas alert: EVM Studio Local base fee is below 15 Gwei.', time: Date.now() - 4_000 },
  ]);
  const [gasAlerts, setGasAlerts] = useState<GasAlertRule[]>([
    { id: 'ga-1', networkId: 'studio-local', condition: 'below', thresholdGwei: 15, enabled: true },
    { id: 'ga-2', networkId: 'eth-mainnet', condition: 'above', thresholdGwei: 40, enabled: true },
  ]);
  const [logs, setLogs] = useState<StudioLog[]>([
    { id: 'l-3', timestamp: Date.now() - 2000, level: 'info', source: 'Compiler', message: '[READY] Offline solc compiler engine connected. Type "help" for commands.' },
    { id: 'l-2', timestamp: Date.now() - 5000, level: 'success', source: 'Auditor', message: '[READY] Offline SWC + SmartBugs security engine loaded (zero API key).' },
    { id: 'l-1', timestamp: Date.now() - 8000, level: 'info', source: 'EVM', message: '[BOOT] Local EVM node started (Chain ID 31337 · Block #4 · 6 funded accounts).' },
  ]);

  const t = getTranslations();
  const activeFile = files.find((f) => f.id === activeFileId) ?? files[0];
  const activeNetwork = SEED_NETWORKS.find((n) => n.id === selectedNetworkId) ?? SEED_NETWORKS[0];
  const autoCompileTimer = useRef<number | null>(null);

  const pushLog = (level: StudioLog['level'], source: StudioLog['source'], message: string, file?: string, line?: number) => {
    setLogs((prev) => [{ id: `log-${Date.now()}-${Math.random()}`, timestamp: Date.now(), level, source, message, file, line }, ...prev.slice(0, 120)]);
  };

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  const pushNotification = (text: string) => {
    setNotifications((prev) => [{ id: `ntf-${Date.now()}-${Math.random()}`, text, time: Date.now() }, ...prev.slice(0, 14)]);
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem(STORAGE_KEY_THEME, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_FILES, JSON.stringify(files));
  }, [files]);

  useEffect(() => {
    fetchCompilerInfo()
      .then((data) => {
        if (data?.version) {
          const short = String(data.version).split('+')[0];
          setCompilerVersion(short);
        }
      })
      .catch(() => {});
  }, []);

  const auditReport = useMemo(() => runSecurityAudit(activeFile.content, activeFile.path), [activeFile.content, activeFile.path]);
  const doctorDiagnostics = useMemo(() => runCodeDoctor(activeFile.content), [activeFile.content]);

  useEffect(() => {
    const existingTest = files.find((f) => f.folder === 'tests' && f.name.startsWith(activeFile.name.replace('.sol', '')));
    if (existingTest) {
      setSplitTestCode(existingTest.content);
    } else {
      setSplitTestCode(generateTestContract(activeFile.content, auditReport, activeFile.path));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFileId]);

  const handleSelectFile = (id: string) => {
    setActiveFileId(id);
    if (!openTabIds.includes(id)) {
      setOpenTabIds((prev) => [...prev, id]);
    }
  };

  const handleCloseTab = (id: string) => {
    const remaining = openTabIds.filter((tid) => tid !== id);
    if (remaining.length === 0) return;
    setOpenTabIds(remaining);
    if (activeFileId === id) {
      setActiveFileId(remaining[remaining.length - 1]);
    }
  };

  const updateActiveFileContent = (content: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === activeFileId ? { ...f, content, isModified: true, updatedAt: Date.now() } : f)),
    );
    if (autoCompile) {
      if (autoCompileTimer.current) window.clearTimeout(autoCompileTimer.current);
      autoCompileTimer.current = window.setTimeout(() => {
        void handleCompile();
      }, 900);
    }
  };

  const handleCreateFile = (folder: string, name: string) => {
    const path = `${folder}/${name}`;
    const contractStem = name.replace(/\.sol$/i, '').replace(/[^A-Za-z0-9_]/g, '') || 'NewContract';
    const content = name.endsWith('.sol')
      ? `// SPDX-License-Identifier: MIT\npragma solidity 0.8.24;\n\n/// @title ${contractStem}\ncontract ${contractStem} {\n    address public owner;\n\n    constructor() {\n        owner = msg.sender;\n    }\n}\n`
      : '';
    const newFile: WorkspaceFile = {
      id: `file-${Date.now()}`,
      path,
      name,
      folder,
      content,
      language: name.endsWith('.json') ? 'json' : name.endsWith('.md') ? 'markdown' : 'solidity',
      updatedAt: Date.now(),
    };
    setFiles((prev) => [...prev, newFile]);
    setActiveFileId(newFile.id);
    setOpenTabIds((prev) => [...prev, newFile.id]);
    pushLog('info', 'Compiler', `[FILE] Created ${path}`);
  };

  const handleCreateFolder = (name: string) => {
    if (!extraFolders.includes(name)) setExtraFolders((prev) => [...prev, name]);
    pushLog('info', 'Compiler', `[FOLDER] Created directory ${name}/`);
  };

  const handleDeleteFile = (id: string) => {
    const target = files.find((f) => f.id === id);
    const nextFiles = files.filter((f) => f.id !== id);
    if (nextFiles.length === 0) return;
    setFiles(nextFiles);
    setOpenTabIds((prev) => {
      const filtered = prev.filter((tid) => tid !== id);
      return filtered.length ? filtered : [nextFiles[0].id];
    });
    if (activeFileId === id) setActiveFileId(nextFiles[0].id);
    if (target) pushLog('warning', 'Compiler', `[DELETE] Removed ${target.path}`);
  };

  const handleImportFiles = (items: Array<{ folder: string; name: string; content: string }>) => {
    const created: WorkspaceFile[] = items.map((it, idx) => ({
      id: `import-${Date.now()}-${idx}`,
      path: `${it.folder}/${it.name}`,
      name: it.name,
      folder: it.folder,
      content: it.content,
      language: it.name.endsWith('.json') ? 'json' : 'solidity',
      updatedAt: Date.now(),
    }));
    setFiles((prev) => [...prev, ...created]);
    if (created[0]) {
      setActiveFileId(created[0].id);
      setOpenTabIds((prev) => [...prev, created[0].id]);
    }
    pushLog('success', 'Compiler', `[IMPORT] Imported ${created.length} file(s) into workspace.`);
  };

  const handleFlattenActive = () => {
    const res = flattenSoliditySources(activeFile.path, files);
    const outName = activeFile.name.replace(/\.sol$/i, '.flattened.sol');
    downloadTextFile(outName, res.flattened, 'text/plain');
    pushLog('success', 'Compiler', `[FLATTEN] Exported ${outName} (${res.includedFiles.length} merged source unit(s)).`);
    pushNotification(`Downloaded flattened contract: ${outName}`);
  };

  const handleCompile = async (extraSources?: Record<string, string>) => {
    const autoEvm = resolveAutoEvmVersion(selectedSolidityVersion);
    setIsCompiling(true);
    pushLog(
      'info',
      'Compiler',
      `[START] Compiling ${activeFile.name} · solc ${selectedSolidityVersion} · opt ${optimizerEnabled ? `${optimizerRuns} runs` : 'off'}${viaIR ? ' · via-IR' : ''}`,
      activeFile.path,
    );
    try {
      const sources: Record<string, string> = {};
      for (const f of files) {
        if (f.language === 'solidity') sources[f.path] = f.content;
      }
      if (extraSources) {
        Object.assign(sources, extraSources);
      }
      pushLog('info', 'Compiler', `[SOLC] Resolving ${Object.keys(sources).length} source unit(s) & generating ABI/bytecode/opcodes...`);

      const resp = await compileWithEngine({
        sources,
        targetFile: activeFile.path,
        requestedVersion: selectedSolidityVersion,
        optimizerEnabled,
        optimizerRuns,
        evmVersion: autoEvm,
        viaIR,
        metadataHash: 'ipfs',
      });
      const data = (resp.data ?? {}) as Partial<CompilationResult> & { error?: string };
      if (!resp.ok) {
        const msg = typeof data?.error === 'string' ? data.error : `Compiler server returned HTTP ${resp.status}.`;
        setCompilation({
          success: false,
          compilerVersion,
          requestedVersion: selectedSolidityVersion,
          evmVersion: autoEvm,
          optimizerEnabled,
          optimizerRuns,
          viaIR,
          metadataHash: 'ipfs',
          durationMs: 0,
          errors: [{ severity: 'error', message: msg, formattedMessage: msg }],
          contracts: [],
          compiledAt: Date.now(),
        });
        pushLog('error', 'Compiler', `[ERROR] ${msg}`, activeFile.path);
        return;
      }
      const result: CompilationResult = {
        success: Boolean(data.success),
        compilerVersion: typeof data.compilerVersion === 'string' ? data.compilerVersion : compilerVersion,
        requestedVersion: typeof data.requestedVersion === 'string' ? data.requestedVersion : selectedSolidityVersion,
        evmVersion: typeof data.evmVersion === 'string' ? data.evmVersion : autoEvm,
        optimizerEnabled,
        optimizerRuns,
        viaIR,
        metadataHash: 'ipfs',
        durationMs: typeof data.durationMs === 'number' ? data.durationMs : 0,
        errors: Array.isArray(data.errors) ? data.errors : [],
        contracts: Array.isArray(data.contracts) ? data.contracts : [],
        compiledAt: Date.now(),
      };
      setCompilation(result);
      if (result.success) {
        const primary = result.contracts.find((c) => c.name === auditReport.contractName) ?? result.contracts[0];
        pushLog(
          'success',
          'Compiler',
          `[DONE] Compiled ${result.contracts.length} artifact(s) in ${result.durationMs}ms${primary ? ` · ${primary.name} creation ${primary.bytecodeSizeBytes}B · runtime ${primary.deployedSizeBytes}B · ${primary.abi.length} ABI` : ''}`,
          activeFile.path,
        );
        pushNotification(`Compiled ${activeFile.name} cleanly (${result.contracts.length} artifact(s)).`);
      } else {
        const firstErr = result.errors.find((e) => e.severity === 'error');
        pushLog('error', 'Compiler', `[FAILED] ${firstErr?.message ?? 'Compilation failed.'}`, activeFile.path, firstErr?.line);
      }
    } catch (err) {
      pushLog('error', 'Compiler', `[ERROR] ${err instanceof Error ? err.message : 'Compiler request failed.'}`);
    } finally {
      setIsCompiling(false);
    }
  };

  const handleDeploy = ({
    contractName,
    valueEth,
    constructorArgs,
    networkId,
  }: {
    contractName: string;
    valueEth: string;
    constructorArgs: string[];
    networkId: string;
  }) => {
    const netLabel = SEED_NETWORKS.find((n) => n.id === networkId)?.name ?? activeNetwork.name;
    const sender = chain.accounts[selectedAccountIndex] ?? chain.accounts[0];
    const compiled = compilation?.contracts.find((c) => c.name === contractName);

    pushLog('info', 'EVM', `[DEPLOY] Preparing ${contractName || auditReport.contractName} from ${shortenHex(sender.address)} -> ${netLabel} (nonce ${sender.nonce})`);
    pushLog('info', 'EVM', `[SIGN] Signing creation transaction (${compiled ? `${compiled.bytecodeSizeBytes}B initcode` : 'fallback initcode'}) · value ${valueEth || '0'} ETH`);

    if (!compiled) {
      pushLog('warning', 'EVM', `[NOTICE] ${contractName || auditReport.contractName} was not compiled first; deploying with studio stub artifact. Run Compile for exact solc bytecode.`);
    }
    const res = deployContractOnChain(chain, {
      fromIndex: selectedAccountIndex,
      compiled,
      contractName: contractName || auditReport.contractName,
      file: activeFile.path,
      abi: compiled?.abi ?? [
        { type: 'function', name: 'deposit', stateMutability: 'payable', inputs: [] },
        { type: 'function', name: 'withdraw', stateMutability: 'nonpayable', inputs: [] },
        { type: 'function', name: 'changeOwner', stateMutability: 'nonpayable', inputs: [{ name: 'newOwner', type: 'address' }] },
      ],
      bytecode: compiled?.bytecode ?? '608060405234801561001057600080fd5b50',
      deployedBytecode: compiled?.deployedBytecode ?? compiled?.bytecode ?? '6080604052',
      sourceCode: activeFile.content,
      compilerVersion: selectedSolidityVersion,
      evmVersion: resolveAutoEvmVersion(selectedSolidityVersion),
      optimizerEnabled,
      optimizerRuns,
      constructorArgs,
      valueEth,
    });
    setChain(res.state);
    pushLog(
      'success',
      'EVM',
      `[MINED] Deployed ${res.contract.name} at ${res.contract.address} · Block #${res.block.number} · Gas ${res.tx.gasUsed.toLocaleString()} · Tx ${shortenHex(res.tx.hash, 8, 6)}`,
    );
    pushNotification(`${res.contract.name} deployed in Block #${res.block.number} · ${shortenHex(res.contract.address)}`);
    setRightTab('deploy');
  };

  const handleCallContract = (params: { contractAddress: string; methodName: string; args: string[]; valueEth: string }) => {
    try {
      pushLog('info', 'EVM', `[CALL] Sending ${params.methodName}(${params.args.join(', ')}) to ${shortenHex(params.contractAddress)}...`);
      const res = executeContractCall(chain, { fromIndex: selectedAccountIndex, ...params });
      setChain(res.state);
      pushLog(
        res.tx.status === 'success' ? 'success' : 'error',
        'EVM',
        `[${res.tx.status === 'success' ? 'MINED' : 'REVERT'}] ${res.tx.method} -> ${res.output} · Block #${res.tx.blockNumber} · Gas ${res.tx.gasUsed.toLocaleString()} · Tx ${shortenHex(res.tx.hash)}`,
      );
    } catch (err) {
      pushLog('error', 'EVM', `[ERROR] ${err instanceof Error ? err.message : 'Execution failed'}`);
    }
  };

  const handleSendEth = (to: string, valueEth: string) => {
    const res = sendNativeTransfer(chain, selectedAccountIndex, to, valueEth);
    setChain(res.state);
    pushLog('success', 'Wallet', `[MINED] Sent ${valueEth} ETH to ${shortenHex(to)} · Block #${res.tx.blockNumber} · Tx ${shortenHex(res.tx.hash)}`);
  };

  const handleMineBlock = () => {
    const next = mineEmptyBlock(chain);
    setChain(next);
    const b = next.blocks[next.blocks.length - 1];
    pushLog('info', 'EVM', `[BLOCK] Mined Block #${b.number} · Hash ${shortenHex(b.hash)} · Base fee ${b.baseFeeGwei} Gwei`);
    for (const rule of gasAlerts) {
      if (rule.enabled && rule.networkId === 'studio-local') {
        if (rule.condition === 'below' && b.baseFeeGwei <= rule.thresholdGwei) {
          pushNotification(`Gas Alert: base fee dropped to ${b.baseFeeGwei} Gwei (<= ${rule.thresholdGwei}).`);
        }
      }
    }
  };

  const handleResetChain = () => {
    const fresh = mineGenesisAndSeedChain(activeNetwork.isLocal ? activeNetwork.chainId : 31337);
    setChain(fresh);
    pushLog('warning', 'EVM', '[RESET] Blockchain reset to genesis state with seeded ERC-20 and ERC-721 contracts.');
  };

  const handleApplyDoctorFix = (d: DoctorDiagnostic) => {
    const nextCode = applyDoctorFix(activeFile.content, d);
    updateActiveFileContent(nextCode);
    pushLog('success', 'Doctor', `[FIX] Applied quick fix on line ${d.line}: ${d.replacement ?? 'fixed'}`);
  };

  const handleFixAllSpelling = () => {
    const res = applyAllSpellingFixes(activeFile.content);
    updateActiveFileContent(res.code);
    pushLog('success', 'Doctor', `[FIX] Auto-fixed ${res.fixedCount} spelling typo(s) in ${activeFile.name}.`);
  };

  const handleRefactor = (action: 'cei-reentrancy' | 'fix-tx-origin' | 'pin-pragma' | 'add-natspec' | 'optimize-loops' | 'add-zero-check') => {
    const res = refactorContract(activeFile.content, action);
    updateActiveFileContent(res.code);
    pushLog('info', 'Auditor', `[REFACTOR] ${res.summary}`, activeFile.path);
    pushNotification(res.summary);
  };

  const handleApplyAuditPatch = (finding: AuditFinding) => {
    const nextCode = applyAuditFindingPatch(activeFile.content, finding);
    updateActiveFileContent(nextCode);
    pushLog('success', 'Auditor', `[PATCH] Applied fix for ${finding.swcId} (line ${finding.line}).`);
  };

  const handleGenerateSplitTest = () => {
    const generated = generateTestContract(activeFile.content, auditReport, activeFile.path);
    setSplitTestCode(generated);
    setActiveView('split');
    pushLog('info', 'Auditor', `[TEST] Generated independent security test contract for ${auditReport.contractName}.`);
  };

  const handleValidateFixesInSplit = () => {
    let code = activeFile.content;
    code = refactorContract(code, 'cei-reentrancy').code;
    code = refactorContract(code, 'fix-tx-origin').code;
    code = refactorContract(code, 'add-zero-check').code;
    code = refactorContract(code, 'pin-pragma').code;
    code = refactorContract(code, 'optimize-loops').code;
    setFiles((prev) => prev.map((f) => (f.id === activeFileId ? { ...f, content: code, updatedAt: Date.now() } : f)));
    pushLog('success', 'Auditor', `[VALIDATE] Applied recommended security fixes to ${activeFile.name}.`);
    pushNotification('Security fixes applied. Re-run Split Test Suite to confirm.');
  };

  const handleJumpToLine = (line: number) => {
    setActiveView('ide');
    setJumpToLine({ line, nonce: Date.now() });
  };

  const handleRunTerminalCommand = (raw: string) => {
    const cmd = raw.toLowerCase();
    pushLog('info', 'EVM', `$ ${raw}`);
    if (cmd === 'help') {
      pushLog('info', 'EVM', 'Commands: compile | audit | deploy | flatten | oz | gas | doctor | solc | mine | accounts | blocks | networks | version | status | reset | clear');
    } else if (cmd === 'clear') {
      setLogs([]);
    } else if (cmd === 'compile') {
      void handleCompile();
    } else if (cmd === 'flatten') {
      handleFlattenActive();
    } else if (cmd === 'oz' || cmd === 'openzeppelin') {
      setOzOpen(true);
      pushLog('info', 'Compiler', 'Opened OpenZeppelin v5.6.1 Library Browser (312 contracts installed offline).');
    } else if (cmd === 'doctor') {
      pushLog('info', 'Doctor', `${activeFile.name}: ${doctorDiagnostics.length} diagnostic(s) detected.`);
    } else if (cmd === 'gas') {
      const primary = compilation?.contracts.find((c) => c.name === auditReport.contractName) ?? compilation?.contracts[0];
      if (!primary) {
        pushLog('warning', 'Compiler', 'Compile a contract first to estimate deployment gas.');
      } else {
        const est = estimateDeploymentGas(primary.bytecode, primary.deployedSizeBytes, chain.baseFeeGwei);
        pushLog('info', 'Compiler', `${primary.name} deploy estimate: ${est.totalGas.toLocaleString()} gas (~${est.estimatedEth} ETH at ${chain.baseFeeGwei} Gwei).`);
      }
    } else if (cmd === 'solc') {
      pushLog('info', 'Compiler', `${SOLIDITY_VERSIONS.length} official Solidity releases available (0.4.0 through 0.9.0). Selected: ${selectedSolidityVersion}.`);
    } else if (cmd === 'audit') {
      pushLog('info', 'Auditor', `Audit of ${activeFile.name}: score ${auditReport.metrics.securityScore}/100 · ${auditReport.findings.length} findings (${auditReport.summary.Critical} critical, ${auditReport.summary.High} high).`);
    } else if (cmd === 'deploy') {
      handleDeploy({ contractName: auditReport.contractName, valueEth: '0', constructorArgs: [], networkId: selectedNetworkId });
    } else if (cmd === 'mine') {
      handleMineBlock();
    } else if (cmd === 'reset') {
      handleResetChain();
    } else if (cmd === 'accounts') {
      chain.accounts.forEach((a) => pushLog('info', 'Wallet', `#${a.index} ${a.address} · ${a.balanceEth} ETH · nonce ${a.nonce}`));
    } else if (cmd === 'blocks') {
      const latest = chain.blocks[chain.blocks.length - 1];
      pushLog('info', 'EVM', `Total blocks: ${chain.blocks.length} · Latest: #${latest?.number ?? 0} (${shortenHex(latest?.hash ?? '')}) · BaseFee: ${chain.baseFeeGwei} Gwei`);
    } else if (cmd === 'networks') {
      pushLog('info', 'EVM', `Networks: ${SEED_NETWORKS.map((n) => `${n.name}(${n.chainId})`).join(', ')}`);
    } else if (cmd === 'version') {
      pushLog('info', 'Compiler', `Selected profile: solc ${selectedSolidityVersion} · Active offline engine: solc ${compilerVersion}`);
    } else if (cmd === 'status') {
      pushLog('success', 'EVM', `Network: ${activeNetwork.name} (${chain.chainId}) · Blocks: ${chain.blocks.length} · Txns: ${chain.transactions.length} · Contracts: ${chain.contracts.length}`);
    } else {
      pushLog('warning', 'EVM', `Unknown command "${raw}". Type "help" for available commands.`);
    }
  };

  const navItems: Array<{ id: WorkspaceView; label: string; icon: typeof Code2 }> = [
    { id: 'ide', label: t.nav.ide, icon: Code2 },
    { id: 'split', label: t.nav.split, icon: Columns2 },
    { id: 'explorer', label: t.nav.explorer, icon: Blocks },
    { id: 'auditor', label: t.nav.auditor, icon: ShieldCheck },
    { id: 'analytics', label: t.nav.analytics, icon: BarChart3 },
    { id: 'tools', label: t.nav.tools, icon: Wrench },
    { id: 'desktop', label: t.nav.desktop, icon: Monitor },
  ];

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-50 dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100">
      {/* Clean 3-Zone Top Bar */}
      <header className="h-12 shrink-0 flex items-center justify-between gap-6 px-4 bg-white dark:bg-[#0F141D] border-b border-slate-200 dark:border-slate-800/90 z-30">
        <a
          href="#top"
          onClick={(e) => { e.preventDefault(); setActiveView('ide'); }}
          className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          {t.brand}
        </a>

        <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-400" aria-label="Primary Workspace Navigation">
          {navItems.slice(0, 5).map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  active
                    ? 'text-blue-600 dark:text-blue-400 border-blue-500'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open command palette"
            className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Search className="w-3 h-3" />
            <span>Commands</span>
            <kbd className="font-mono text-[10px] opacity-75">Ctrl K</kbd>
          </button>
          <button
            type="button"
            onClick={() => setWizardOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Rocket className="w-3.5 h-3.5" />
            {t.actions.deploy}
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Activity Rail */}
        <aside className="w-12 shrink-0 flex flex-col items-center justify-between py-2 bg-white dark:bg-[#0F141D] border-r border-slate-200 dark:border-slate-800/90">
          <div className="flex flex-col items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  onClick={() => setActiveView(item.id)}
                  className={`w-9 h-9 rounded-md flex items-center justify-center transition-colors ${
                    active
                      ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-1 relative">
            <button
              type="button"
              title="Notifications"
              aria-label="Toggle notifications"
              onClick={() => setNotifOpen((v) => !v)}
              className="w-9 h-9 rounded-md flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Bell className="w-4 h-4" />
            </button>
            <button
              type="button"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="w-9 h-9 rounded-md flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {notifOpen && (
              <div className="absolute bottom-2 left-12 z-50 w-72 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] shadow-xl overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
                  <span>Notifications</span>
                  <button type="button" onClick={() => setNotifOpen(false)} aria-label="Close notifications" className="p-0.5 hover:text-red-500">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                  {notifications.map((n) => (
                    <div key={n.id} className="px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                      {n.text}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Main Active View */}
        <main className="flex-1 min-w-0 min-h-0 overflow-hidden">
          {activeView === 'ide' && (
            <div className="flex flex-col lg:grid lg:grid-cols-[230px_1fr_360px] h-full min-h-0 overflow-hidden">
              <div className="flex lg:hidden items-center border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141D] text-xs shrink-0">
                {(['files', 'editor', 'tools'] as const).map((pane) => (
                  <button
                    key={pane}
                    type="button"
                    onClick={() => setMobileIdePane(pane)}
                    className={`flex-1 py-2 font-medium capitalize border-b-2 transition-colors ${
                      mobileIdePane === pane
                        ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                        : 'border-transparent text-slate-500'
                    }`}
                  >
                    {pane === 'tools' ? 'Compile & Deploy' : pane}
                  </button>
                ))}
              </div>

              <div className={`${mobileIdePane === 'files' ? 'flex-1 min-h-0 overflow-hidden' : 'hidden'} lg:block lg:min-h-0 lg:overflow-hidden`}>
                <FileExplorer
                  files={files}
                  folders={extraFolders}
                  activeFileId={activeFileId}
                  onSelectFile={(id) => { handleSelectFile(id); setMobileIdePane('editor'); }}
                  onCreateFile={handleCreateFile}
                  onCreateFolder={handleCreateFolder}
                  onDeleteFile={handleDeleteFile}
                  onImportFiles={handleImportFiles}
                  onOpenOpenZeppelin={() => setOzOpen(true)}
                />
              </div>

              <section className={`${mobileIdePane === 'editor' ? 'flex flex-1' : 'hidden'} lg:flex flex-col min-w-0 min-h-0 overflow-hidden bg-white dark:bg-[#0B0E14]`}>
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0F141D] shrink-0">
                  <div className="flex items-center overflow-x-auto min-w-0">
                    {openTabIds.map((tid) => {
                      const f = files.find((x) => x.id === tid);
                      if (!f) return null;
                      const active = tid === activeFileId;
                      return (
                        <div
                          key={tid}
                          className={`flex items-center gap-2 px-3 py-2 text-xs border-r border-slate-200 dark:border-slate-800 shrink-0 ${
                            active
                              ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 font-medium'
                              : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <button type="button" onClick={() => setActiveFileId(tid)} className="whitespace-nowrap">
                            {f.name}
                          </button>
                          {openTabIds.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Close ${f.name}`}
                              onClick={() => handleCloseTab(tid)}
                              className="text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2 px-3 shrink-0 text-[11px] text-slate-500">
                    <button
                      type="button"
                      onClick={() => setActiveView('auditor')}
                      className="hover:text-blue-600 dark:hover:text-blue-400 whitespace-nowrap"
                    >
                      Audit: {auditReport.metrics.securityScore}/100
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setConsoleOpen((v) => !v)}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                    >
                      <Terminal className="w-3 h-3" /> Terminal
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-hidden">
                  <SolidityEditor
                    value={activeFile.content}
                    onChange={updateActiveFileContent}
                    theme={theme}
                    filePath={activeFile.path}
                    diagnostics={doctorDiagnostics}
                    findings={auditReport.findings}
                    jumpToLine={jumpToLine}
                  />
                </div>

                {consoleOpen && (
                  <TerminalPanel
                    logs={logs}
                    onClearLogs={() => setLogs([])}
                    onRunCommand={handleRunTerminalCommand}
                    isCompiling={isCompiling}
                    doctorDiagnostics={doctorDiagnostics}
                    compilation={compilation}
                    activeContractName={auditReport.contractName}
                    onJumpToLine={handleJumpToLine}
                  />
                )}
              </section>

              <div className={`${mobileIdePane === 'tools' ? 'flex-1 min-h-0 overflow-hidden' : 'hidden'} lg:block lg:min-h-0 lg:overflow-hidden`}>
                <RightWorkbench
                  tab={rightTab}
                  onChangeTab={setRightTab}
                  activeCode={activeFile.content}
                  activeFileName={activeFile.name}
                  activeFilePath={activeFile.path}
                  baseFeeGwei={chain.baseFeeGwei}
                  compilerVersionLabel={compilerVersion}
                  selectedSolidityVersion={selectedSolidityVersion}
                  onChangeSolidityVersion={setSelectedSolidityVersion}
                  optimizerEnabled={optimizerEnabled}
                  onToggleOptimizer={setOptimizerEnabled}
                  optimizerRuns={optimizerRuns}
                  onChangeOptimizerRuns={setOptimizerRuns}
                  viaIR={viaIR}
                  onToggleViaIR={setViaIR}
                  autoCompile={autoCompile}
                  onToggleAutoCompile={setAutoCompile}
                  isCompiling={isCompiling}
                  compilation={compilation}
                  onCompile={() => handleCompile()}
                  onFlattenActive={handleFlattenActive}
                  networks={SEED_NETWORKS}
                  selectedNetworkId={selectedNetworkId}
                  onSelectNetwork={setSelectedNetworkId}
                  accounts={chain.accounts}
                  selectedAccountIndex={selectedAccountIndex}
                  onSelectAccount={setSelectedAccountIndex}
                  deployedContracts={chain.contracts}
                  onDeploy={handleDeploy}
                  onCallContract={handleCallContract}
                  onSendEth={handleSendEth}
                  onOpenWizard={() => setWizardOpen(true)}
                  doctorDiagnostics={doctorDiagnostics}
                  onApplyDoctorFix={handleApplyDoctorFix}
                  onFixAllSpelling={handleFixAllSpelling}
                  onJumpToLine={handleJumpToLine}
                  auditReport={auditReport}
                  onRefactor={handleRefactor}
                  onGenerateSplitTest={handleGenerateSplitTest}
                />
              </div>
            </div>
          )}

          {activeView === 'split' && (
            <SplitTestView
              originalFile={activeFile}
              testCode={splitTestCode}
              onChangeTestCode={setSplitTestCode}
              theme={theme}
              auditReport={auditReport}
              onToggleOriginalLock={() =>
                setFiles((prev) =>
                  prev.map((f) => (f.id === activeFileId ? { ...f, locked: !(f.locked ?? true) } : f)),
                )
              }
              onRegenerateTest={() => {
                setSplitTestCode(generateTestContract(activeFile.content, auditReport, activeFile.path));
                pushLog('info', 'Auditor', `[TEST] Regenerated security test contract for ${activeFile.name}.`);
              }}
              onApplyTopFixes={handleValidateFixesInSplit}
              onCompileBoth={() => handleCompile({ [`tests/${auditReport.contractName}.t.sol`]: splitTestCode })}
            />
          )}

          {activeView === 'explorer' && (
            <ExplorerView
              chain={chain}
              networkName={activeNetwork.name}
              onMineBlock={handleMineBlock}
              onResetChain={handleResetChain}
              onCallContract={handleCallContract}
            />
          )}

          {activeView === 'auditor' && (
            <AuditorView
              report={auditReport}
              onRescan={() => pushLog('info', 'Auditor', `[SCAN] Rescanned ${activeFile.name}: ${auditReport.findings.length} finding(s).`)}
              onApplyPatch={handleApplyAuditPatch}
              onGenerateTest={handleGenerateSplitTest}
              onOpenLineInIde={handleJumpToLine}
            />
          )}

          {activeView === 'analytics' && (
            <AnalyticsView
              chain={chain}
              gasHistory={chain.gasHistory}
              networks={SEED_NETWORKS}
              auditReport={auditReport}
              theme={theme}
              gasAlerts={gasAlerts}
              onAddGasAlert={(rule) => {
                setGasAlerts((prev) => [{ ...rule, id: `ga-${Date.now()}` }, ...prev]);
                pushNotification(`Added gas alert: ${rule.condition} ${rule.thresholdGwei} Gwei.`);
              }}
              onRemoveGasAlert={(id) => setGasAlerts((prev) => prev.filter((r) => r.id !== id))}
            />
          )}

          {activeView === 'tools' && (
            <ToolsView
              chain={chain}
              accounts={chain.accounts}
              selectedAccountIndex={selectedAccountIndex}
              onSelectAccount={setSelectedAccountIndex}
              onCreateProposal={(to, val, desc) => {
                setChain((prev) => createMultisigProposal(prev, selectedAccountIndex, to, val, desc));
                pushLog('info', 'Wallet', `[MULTISIG] Created proposal: ${val} ETH -> ${shortenHex(to)}`);
              }}
              onConfirmProposal={(id, signerIdx, execNow) => {
                setChain((prev) => confirmAndMaybeExecuteMultisig(prev, id, signerIdx, execNow));
                pushLog('success', 'Wallet', `[MULTISIG] Proposal #${id} ${execNow ? 'executed on Blockchain' : 'confirmed'}.`);
              }}
              onOpenWizard={() => setWizardOpen(true)}
            />
          )}

          {activeView === 'desktop' && <DesktopExportView />}
        </main>
      </div>

      <DeployWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        contractName={auditReport.contractName}
        auditReport={auditReport}
        compilation={compilation}
        networks={SEED_NETWORKS}
        selectedNetworkId={selectedNetworkId}
        onSelectNetwork={setSelectedNetworkId}
        accounts={chain.accounts}
        selectedAccountIndex={selectedAccountIndex}
        onSelectAccount={setSelectedAccountIndex}
        onCompile={() => handleCompile()}
        onDeploy={handleDeploy}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        files={files}
        theme={theme}
        onOpenFile={handleSelectFile}
        onNavigate={setActiveView}
        onCompile={() => {
          setActiveView('ide');
          setRightTab('compiler');
          void handleCompile();
        }}
        onOpenDeployWizard={() => setWizardOpen(true)}
        onMineBlock={handleMineBlock}
        onResetChain={handleResetChain}
        onFlattenActive={handleFlattenActive}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onOpenOpenZeppelin={() => setOzOpen(true)}
      />

      <OpenZeppelinModal
        open={ozOpen}
        onClose={() => setOzOpen(false)}
        onInsertImport={(importStmt) => {
          if (activeFile.content.includes(importStmt)) {
            pushLog('info', 'Compiler', `[OZ] ${importStmt} is already present in ${activeFile.name}.`);
            return;
          }
          const lines = activeFile.content.split('\n');
          const pragmaIdx = lines.findIndex((l) => /pragma\s+solidity\b/.test(l));
          if (pragmaIdx >= 0) {
            lines.splice(pragmaIdx + 1, 0, importStmt);
          } else {
            lines.unshift(importStmt);
          }
          updateActiveFileContent(lines.join('\n'));
          pushLog('success', 'Compiler', `[OZ] Inserted ${importStmt} into ${activeFile.name}.`);
          pushNotification(`Inserted ${importStmt}`);
        }}
        onCopyToWorkspace={(name, content) => {
          handleImportFiles([{ folder: 'openzeppelin', name, content }]);
          setActiveView('ide');
        }}
      />
    </div>
  );
}
