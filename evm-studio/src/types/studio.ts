export type ThemeMode = 'dark' | 'light';

export type WorkspaceView =
  | 'ide'
  | 'split'
  | 'explorer'
  | 'auditor'
  | 'analytics'
  | 'tools'
  | 'desktop';

export type RightPanelTab = 'compiler' | 'deploy' | 'doctor' | 'assistant';

export interface WorkspaceFile {
  id: string;
  path: string; // e.g. "contracts/VulnerableBank.sol"
  name: string;
  folder: string; // e.g. "contracts" or "tests"
  content: string;
  language: 'solidity' | 'json' | 'markdown' | 'javascript';
  locked?: boolean;
  isModified?: boolean;
  updatedAt: number;
}

export interface NetworkConfig {
  id: string;
  name: string;
  chainId: number;
  rpcUrl: string;
  symbol: string;
  explorerUrl: string;
  isLocal: boolean;
  gasMultiplier: number; // relative to Ethereum mainnet cost
  baseFeeGwei: number;
  blockTimeSec: number;
  congestion: 'Low' | 'Moderate' | 'High';
}

export interface TestAccount {
  index: number;
  label: string;
  address: string;
  privateKey: string;
  balanceEth: string; // decimal string
  nonce: number;
}

export interface AbiItem {
  type: 'function' | 'constructor' | 'event' | 'error' | 'fallback' | 'receive';
  name?: string;
  inputs?: Array<{ name: string; type: string; indexed?: boolean; internalType?: string }>;
  outputs?: Array<{ name: string; type: string; internalType?: string }>;
  stateMutability?: 'pure' | 'view' | 'nonpayable' | 'payable';
  anonymous?: boolean;
}

export interface StorageLayoutItem {
  astId?: number;
  contract?: string;
  label: string;
  offset: number;
  slot: string;
  type: string;
}

export interface CompiledContract {
  file: string;
  name: string;
  abi: AbiItem[];
  bytecode: string;
  deployedBytecode: string;
  bytecodeSizeBytes: number;
  deployedSizeBytes: number;
  methodIdentifiers: Record<string, string>;
  gasEstimates: {
    creation?: { codeDepositCost?: string; executionCost?: string; totalCost?: string };
    external?: Record<string, string>;
  } | null;
  opcodes: string;
  deployedOpcodes: string;
  opcodesPreview: string;
  sourceMap?: string;
  metadata?: string;
  storageLayout?: {
    storage?: StorageLayoutItem[];
    types?: Record<string, { label: string; numberOfBytes: string; encoding: string }>;
  } | null;
  devdoc?: Record<string, unknown> | null;
  userdoc?: Record<string, unknown> | null;
  overEip170Limit: boolean;
  overEip3860Limit: boolean;
}

export interface CompilerError {
  severity: 'error' | 'warning' | 'info';
  message: string;
  formattedMessage: string;
  sourceLocation?: { file: string; start: number; end: number };
  errorCode?: string;
  line?: number;
  column?: number;
}

export interface CompilationResult {
  success: boolean;
  compilerVersion: string;
  requestedVersion?: string;
  evmVersion: string;
  optimizerEnabled: boolean;
  optimizerRuns: number;
  viaIR?: boolean;
  metadataHash?: string;
  durationMs: number;
  errors: CompilerError[];
  contracts: CompiledContract[];
  compiledAt: number;
}

export interface DeployedContract {
  address: string;
  name: string;
  file: string;
  abi: AbiItem[];
  creator: string;
  deployTxHash: string;
  blockNumber: number;
  chainId: number;
  networkName: string;
  timestamp: number;
  balanceEth: string;
  constructorArgs: string[];
  verified: boolean;
  bytecode: string;
  deployedBytecode: string;
  opcodes: string;
  deployedOpcodes: string;
  sourceCode: string;
  compilerVersion: string;
  evmVersion: string;
  optimizerEnabled: boolean;
  optimizerRuns: number;
  methodIdentifiers: Record<string, string>;
  storageLayout?: CompiledContract['storageLayout'];
  codeHash: string;
  state: Record<string, string>;
  balances: Record<string, string>; // address -> uint256 string (for vault / ERC20)
  owners?: Record<string, string>; // tokenId -> owner (for NFT)
  nextTokenId?: number;
  tokenMeta?: { name: string; symbol: string; decimals: number; totalSupply: string; kind: 'ERC20' | 'ERC721' | 'CONTRACT' };
}

export interface InternalTransaction {
  id: string;
  parentTxHash: string;
  blockNumber: number;
  timestamp: number;
  type: 'CREATE' | 'CALL' | 'DELEGATECALL' | 'STATICCALL';
  from: string;
  to: string;
  valueEth: string;
  gasLimit: number;
  gasUsed: number;
  depth: number;
  success: boolean;
  note: string;
}

export interface TokenTransfer {
  id: string;
  txHash: string;
  blockNumber: number;
  timestamp: number;
  standard: 'ERC20' | 'ERC721';
  contractAddress: string;
  tokenName: string;
  tokenSymbol: string;
  from: string;
  to: string;
  amountOrTokenId: string;
  decimals?: number;
}

export interface EventLog {
  id: string;
  txHash: string;
  blockNumber: number;
  timestamp: number;
  logIndex: number;
  address: string;
  contractName: string;
  eventName: string;
  signature: string;
  topics: string[];
  data: Record<string, string>;
}

export interface ChainTransaction {
  hash: string;
  blockNumber: number;
  timestamp: number;
  from: string;
  to: string | null;
  contractAddress?: string | null;
  contractName?: string;
  method: string;
  valueEth: string;
  gasPriceGwei: number;
  gasLimit: number;
  gasUsed: number;
  nonce: number;
  status: 'success' | 'reverted';
  errorReason?: string;
  inputHex: string;
  decodedInput: string;
  signature: string;
  txType: 'deploy' | 'call' | 'transfer' | 'erc20' | 'nft' | 'multisig';
  chainId: number;
  logs: EventLog[];
  internalTxs: InternalTransaction[];
  tokenTransfers: TokenTransfer[];
}

export interface ChainBlock {
  number: number;
  hash: string;
  parentHash: string;
  timestamp: number;
  miner: string;
  gasUsed: number;
  gasLimit: number;
  baseFeeGwei: number;
  txHashes: string[];
  chainId: number;
}

export type AuditSeverity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Info' | 'Gas';

export interface AuditFinding {
  id: string;
  ruleId: string;
  swcId: string;
  smartBugsCategory: string;
  title: string;
  titleHi: string;
  severity: AuditSeverity;
  confidence: 'High' | 'Medium' | 'Low';
  line: number;
  codeSnippet: string;
  description: string;
  descriptionHi: string;
  exploitScenario: string;
  recommendation: string;
  recommendationHi: string;
  fixPatch?: {
    find: string;
    replace: string;
    label: string;
  };
  gasSavingEstimate?: number;
  isBusinessLogic?: boolean;
}

export interface CodeQualityMetrics {
  linesOfCode: number;
  commentLines: number;
  functionCount: number;
  complexity: number;
  natSpecCoverage: number; // 0-100
  securityScore: number; // 0-100
  maintainabilityIndex: number; // 0-100
  gasEfficiencyScore: number; // 0-100
}

export interface AuditReport {
  file: string;
  contractName: string;
  scannedAt: number;
  findings: AuditFinding[];
  summary: Record<AuditSeverity, number>;
  metrics: CodeQualityMetrics;
  benchmarkComparison: {
    suite: string;
    detected: number;
    total: number;
    ratePct: number;
  }[];
}

export interface DoctorDiagnostic {
  id: string;
  line: number;
  column: number;
  endColumn: number;
  severity: 'error' | 'warning' | 'info';
  category: 'spelling' | 'syntax' | 'marker' | 'security' | 'convention';
  message: string;
  messageHi: string;
  suggestion?: string;
  badToken?: string;
  replacement?: string;
}

export interface GasPoint {
  time: string;
  baseFee: number;
  priorityFee: number;
  congestion: number;
}

export interface GasAlertRule {
  id: string;
  networkId: string;
  condition: 'below' | 'above';
  thresholdGwei: number;
  enabled: boolean;
  lastTriggeredAt?: number;
}

export interface StudioLog {
  id: string;
  timestamp: number;
  level: 'info' | 'success' | 'warning' | 'error';
  source: 'Compiler' | 'EVM' | 'Auditor' | 'Doctor' | 'Wallet' | 'Gas' | 'ZK';
  message: string;
  file?: string;
  line?: number;
}

export interface MultisigProposal {
  id: number;
  to: string;
  valueEth: string;
  description: string;
  dataHex: string;
  proposer: string;
  confirmations: string[];
  requiredConfirmations: number;
  executed: boolean;
  txHash?: string;
  createdAt: number;
}

export interface TestCaseResult {
  name: string;
  targetIssue: string;
  status: 'passed' | 'vulnerable' | 'pending';
  gasUsed: number;
  detail: string;
}
