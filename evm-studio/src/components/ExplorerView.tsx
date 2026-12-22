import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Box,
  CheckCircle2,
  Coins,
  FileCode2,
  Layers,
  Pickaxe,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ChainBlock,
  ChainTransaction,
  DeployedContract,
  EventLog,
  InternalTransaction,
  TestAccount,
  TokenTransfer,
} from '../types/studio';
import { shortenHex, type EvmChainState } from '../lib/localEvm';
import { BytecodeInspector } from './BytecodeInspector';

type ExplorerTab = 'overview' | 'blocks' | 'txs' | 'contracts' | 'accounts' | 'internal' | 'erc20' | 'nft' | 'events';

interface ExplorerViewProps {
  chain: EvmChainState;
  networkName: string;
  onMineBlock: () => void;
  onResetChain: () => void;
  onCallContract: (params: { contractAddress: string; methodName: string; args: string[]; valueEth: string }) => void;
}

export function ExplorerView({ chain, networkName, onMineBlock, onResetChain, onCallContract }: ExplorerViewProps) {
  const [tab, setTab] = useState<ExplorerTab>('overview');
  const [search, setSearch] = useState('');
  const [selectedTx, setSelectedTx] = useState<ChainTransaction | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<ChainBlock | null>(null);
  const [selectedContract, setSelectedContract] = useState<DeployedContract | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<TestAccount | null>(null);
  const [contractSubTab, setContractSubTab] = useState<'overview' | 'bytecode' | 'abi' | 'source' | 'txs' | 'write'>('bytecode');
  const [writeArgs, setWriteArgs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!selectedContract && !selectedBlock && !selectedAccount && !selectedTx) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedContract(null);
        setSelectedBlock(null);
        setSelectedAccount(null);
        setSelectedTx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedContract, selectedBlock, selectedAccount, selectedTx]);

  const q = search.trim().toLowerCase();

  const allInternalTxs = useMemo<InternalTransaction[]>(
    () => chain.transactions.flatMap((t) => t.internalTxs),
    [chain.transactions],
  );
  const allTokenTransfers = useMemo<TokenTransfer[]>(
    () => chain.transactions.flatMap((t) => t.tokenTransfers),
    [chain.transactions],
  );
  const erc20Transfers = useMemo(
    () => allTokenTransfers.filter((t) => t.standard === 'ERC20'),
    [allTokenTransfers],
  );
  const nftTransfers = useMemo(
    () => allTokenTransfers.filter((t) => t.standard === 'ERC721'),
    [allTokenTransfers],
  );
  const allLogs = useMemo<EventLog[]>(
    () => chain.transactions.flatMap((t) => t.logs),
    [chain.transactions],
  );

  const filteredBlocks = useMemo(
    () =>
      [...chain.blocks].reverse().filter(
        (b) => !q || String(b.number) === q || b.hash.toLowerCase().includes(q) || b.miner.toLowerCase().includes(q),
      ),
    [chain.blocks, q],
  );

  const filteredTxs = useMemo(
    () =>
      chain.transactions.filter(
        (t) =>
          !q ||
          t.hash.toLowerCase().includes(q) ||
          t.from.toLowerCase().includes(q) ||
          (t.to ?? '').toLowerCase().includes(q) ||
          (t.contractAddress ?? '').toLowerCase().includes(q) ||
          t.method.toLowerCase().includes(q) ||
          String(t.blockNumber) === q,
      ),
    [chain.transactions, q],
  );

  const filteredContracts = useMemo(
    () =>
      chain.contracts.filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q) ||
          c.creator.toLowerCase().includes(q),
      ),
    [chain.contracts, q],
  );

  const latestBlock = chain.blocks[chain.blocks.length - 1];

  const tabs: Array<{ id: ExplorerTab; label: string; count?: number; icon: typeof Box }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'blocks', label: 'Blocks', count: chain.blocks.length, icon: Box },
    { id: 'txs', label: 'Transactions', count: chain.transactions.length, icon: Layers },
    { id: 'contracts', label: 'Contracts', count: chain.contracts.length, icon: FileCode2 },
    { id: 'accounts', label: 'Accounts', count: chain.accounts.length, icon: Users },
    { id: 'internal', label: 'Internal Txns', count: allInternalTxs.length, icon: FileCode2 },
    { id: 'erc20', label: 'ERC-20', count: erc20Transfers.length, icon: Coins },
    { id: 'nft', label: 'NFTs', count: nftTransfers.length, icon: Sparkles },
    { id: 'events', label: 'Events', count: allLogs.length, icon: CheckCircle2 },
  ];

  const fmtTime = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const openContractByAddress = (addr: string | null | undefined) => {
    if (!addr) return;
    const found = chain.contracts.find((c) => c.address.toLowerCase() === addr.toLowerCase());
    if (found) {
      setSelectedContract(found);
      setContractSubTab('bytecode');
    } else {
      const acc = chain.accounts.find((a) => a.address.toLowerCase() === addr.toLowerCase());
      if (acc) setSelectedAccount(acc);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-slate-50 dark:bg-[#0B0E14] p-5 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Blockchain
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {networkName} · Chain ID {chain.chainId} · Complete live blocks, transactions, contracts, tokens, NFTs, internal traces & events
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search address, tx hash, contract, block..."
              aria-label="Search blockchain activity"
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11161F] text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="button"
            onClick={onMineBlock}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11161F] hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Pickaxe className="w-3.5 h-3.5 text-blue-500" /> Mine Block
          </button>
          <button
            type="button"
            onClick={onResetChain}
            title="Reset blockchain state"
            aria-label="Reset blockchain"
            className="p-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11161F] hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Latest Block', value: `#${latestBlock?.number ?? 0}`, sub: `Gas limit ${(chain.blockGasLimit / 1e6).toFixed(0)}M` },
          { label: 'Transactions', value: String(chain.transactions.length), sub: `${allInternalTxs.length} internal traces` },
          { label: 'Contracts', value: String(chain.contracts.length), sub: 'Verified bytecode' },
          { label: 'Tokens & NFTs', value: String(allTokenTransfers.length), sub: `${erc20Transfers.length} ERC-20 · ${nftTransfers.length} NFT` },
          { label: 'Event Logs', value: String(allLogs.length), sub: 'Emitted on-chain' },
          { label: 'Base Fee', value: `${chain.baseFeeGwei} Gwei`, sub: `${chain.accounts.length} accounts` },
        ].map((stat) => (
          <div key={stat.label} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{stat.label}</div>
            <div className="text-lg font-semibold font-mono tabular-nums mt-0.5 text-slate-900 dark:text-slate-100">{stat.value}</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{stat.sub}</div>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] overflow-hidden">
        <div className="flex items-center overflow-x-auto border-b border-slate-200 dark:border-slate-800 px-2" role="tablist">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {typeof t.count === 'number' && (
                  <span className="text-[11px] font-mono tabular-nums opacity-70">{t.count}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="overflow-x-auto">
          {tab === 'overview' && (
            <div className="p-4 space-y-4">
              {q && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Showing matches for <span className="font-mono text-slate-900 dark:text-slate-100">"{search}"</span>: {filteredBlocks.length} block(s), {filteredTxs.length} transaction(s), {filteredContracts.length} contract(s).
                </div>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-[#0F141D] border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Box className="w-3.5 h-3.5 text-blue-500" /> Latest Blocks
                    </span>
                    <button
                      type="button"
                      onClick={() => setTab('blocks')}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                    >
                      View all <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredBlocks.slice(0, 6).map((b) => (
                      <button
                        key={b.hash}
                        type="button"
                        onClick={() => setSelectedBlock(b)}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                            <Box className="w-4 h-4 text-slate-500" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold font-mono text-blue-600 dark:text-blue-400">#{b.number}</div>
                            <div className="text-[10px] text-slate-500">{fmtTime(b.timestamp)} · {b.txHashes.length} tx(s)</div>
                          </div>
                        </div>
                        <div className="text-right text-[11px] shrink-0">
                          <div className="font-mono text-slate-600 dark:text-slate-300">{shortenHex(b.miner, 5, 3)}</div>
                          <div className="text-[10px] text-slate-500 tabular-nums">
                            {b.gasUsed.toLocaleString()} gas ({((b.gasUsed / b.gasLimit) * 100).toFixed(1)}%)
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-[#0F141D] border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-blue-500" /> Latest Transactions
                    </span>
                    <button
                      type="button"
                      onClick={() => setTab('txs')}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                    >
                      View all <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredTxs.slice(0, 6).map((tx) => (
                      <button
                        key={tx.hash}
                        type="button"
                        onClick={() => setSelectedTx(tx)}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                            {tx.status === 'success' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-500" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-mono text-blue-600 dark:text-blue-400 truncate">
                              {shortenHex(tx.hash, 6, 4)} · <span className="text-slate-700 dark:text-slate-200 font-semibold">{tx.method}</span>
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 truncate">
                              {shortenHex(tx.from, 5, 3)} → {shortenHex(tx.to ?? tx.contractAddress ?? '', 5, 3)}
                            </div>
                          </div>
                        </div>
                        <div className="text-right text-[11px] shrink-0 font-mono tabular-nums">
                          <div className="text-slate-900 dark:text-slate-100">{tx.valueEth} ETH</div>
                          <div className="text-[10px] text-slate-500">Block #{tx.blockNumber}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-[#0F141D] border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Coins className="w-3.5 h-3.5 text-emerald-500" /> Verified Contracts & Token / NFT Transfers
                    </span>
                    <button
                      type="button"
                      onClick={() => setTab('contracts')}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                    >
                      Contracts <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredContracts.slice(0, 3).map((c) => (
                      <button
                        key={c.address}
                        type="button"
                        onClick={() => { setSelectedContract(c); setContractSubTab('bytecode'); }}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {c.name} <span className="text-[10px] font-normal text-emerald-500">· Verified</span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">{shortenHex(c.address, 6, 4)} · solc v{c.compilerVersion}</div>
                        </div>
                        <span className="text-[11px] text-blue-600 dark:text-blue-400 shrink-0">Inspect Bytecode</span>
                      </button>
                    ))}
                    {allTokenTransfers.slice(0, 3).map((tr, idx) => (
                      <div key={`${tr.txHash}-${idx}`} className="px-4 py-2 text-[11px] flex items-center justify-between gap-2">
                        <div className="min-w-0 truncate">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{tr.standard}</span>
                          <span className="text-slate-500 font-mono"> · {shortenHex(tr.from, 4, 3)} → {shortenHex(tr.to, 4, 3)}</span>
                        </div>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                          {tr.standard === 'ERC20' ? `${Number(tr.amountOrTokenId).toLocaleString()} ${tr.tokenSymbol}` : `${tr.tokenSymbol} #${tr.amountOrTokenId}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-[#0F141D] border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500" /> Internal Traces & Emitted Events
                    </span>
                    <button
                      type="button"
                      onClick={() => setTab('events')}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                    >
                      Events <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {allInternalTxs.slice(0, 3).map((itx, idx) => (
                      <div key={`${itx.parentTxHash}-${idx}`} className="px-4 py-2 text-[11px] flex items-center justify-between gap-2">
                        <div className="min-w-0 truncate font-mono">
                          <span className="font-semibold text-indigo-600 dark:text-indigo-400">{itx.type}</span>
                          <span className="text-slate-500"> · {shortenHex(itx.from, 4, 3)} → {shortenHex(itx.to, 4, 3)}</span>
                        </div>
                        <span className="font-mono text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">{itx.gasUsed.toLocaleString()} gas</span>
                      </div>
                    ))}
                    {allLogs.slice(0, 3).map((ev, idx) => (
                      <button
                        key={`${ev.txHash}-${ev.logIndex}-${idx}`}
                        type="button"
                        onClick={() => openContractByAddress(ev.address)}
                        className="w-full text-left px-4 py-2 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-semibold font-mono text-slate-900 dark:text-slate-100">{ev.eventName}</span>
                          <span className="text-slate-500 font-mono"> · {ev.contractName} ({shortenHex(ev.address, 4, 3)})</span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">Block #{ev.blockNumber}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'contracts' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0F141D] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Contract</th>
                  <th className="py-2.5 px-4 font-medium">Address</th>
                  <th className="py-2.5 px-4 font-medium">Compiler</th>
                  <th className="py-2.5 px-4 font-medium text-right">Creation</th>
                  <th className="py-2.5 px-4 font-medium text-right">Runtime</th>
                  <th className="py-2.5 px-4 font-medium text-right">Balance</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredContracts.map((c) => (
                  <tr
                    key={c.address}
                    onClick={() => { setSelectedContract(c); setContractSubTab('bytecode'); }}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                      {c.name} <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-normal">· Verified</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-blue-600 dark:text-blue-400">{shortenHex(c.address, 6, 4)}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-500">solc v{c.compilerVersion}</td>
                    <td className="py-2.5 px-4 font-mono text-right tabular-nums">{Math.floor(c.bytecode.length / 2).toLocaleString()} B</td>
                    <td className="py-2.5 px-4 font-mono text-right tabular-nums">{Math.floor(c.deployedBytecode.length / 2).toLocaleString()} B</td>
                    <td className="py-2.5 px-4 font-mono text-right tabular-nums">{c.balanceEth} ETH</td>
                    <td className="py-2.5 px-4 text-right">
                      <span className="text-blue-600 dark:text-blue-400 font-medium">Inspect Bytecode</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'accounts' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0F141D] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Account</th>
                  <th className="py-2.5 px-4 font-medium">Address</th>
                  <th className="py-2.5 px-4 font-medium text-right">Balance</th>
                  <th className="py-2.5 px-4 font-medium text-right">Nonce</th>
                  <th className="py-2.5 px-4 font-medium text-right">Txns Sent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {chain.accounts.map((acc) => {
                  const sentCount = chain.transactions.filter((t) => t.from.toLowerCase() === acc.address.toLowerCase()).length;
                  return (
                    <tr
                      key={acc.address}
                      onClick={() => setSelectedAccount(acc)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-medium">{acc.label}</td>
                      <td className="py-2.5 px-4 font-mono text-blue-600 dark:text-blue-400">{acc.address}</td>
                      <td className="py-2.5 px-4 font-mono text-right tabular-nums">{acc.balanceEth} ETH</td>
                      <td className="py-2.5 px-4 font-mono text-right tabular-nums">{acc.nonce}</td>
                      <td className="py-2.5 px-4 font-mono text-right tabular-nums">{sentCount}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {tab === 'blocks' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0F141D] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Block</th>
                  <th className="py-2.5 px-4 font-medium">Hash</th>
                  <th className="py-2.5 px-4 font-medium">Time</th>
                  <th className="py-2.5 px-4 font-medium">Miner</th>
                  <th className="py-2.5 px-4 font-medium text-right">Txns</th>
                  <th className="py-2.5 px-4 font-medium text-right">Gas Used</th>
                  <th className="py-2.5 px-4 font-medium text-right">Base Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredBlocks.map((b) => (
                  <tr
                    key={b.hash}
                    onClick={() => setSelectedBlock(b)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">#{b.number}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300">{shortenHex(b.hash, 8, 6)}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums">{fmtTime(b.timestamp)}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300">{shortenHex(b.miner)}</td>
                    <td className="py-2.5 px-4 font-mono text-right tabular-nums">{b.txHashes.length}</td>
                    <td className="py-2.5 px-4 font-mono text-right tabular-nums">{b.gasUsed.toLocaleString()}</td>
                    <td className="py-2.5 px-4 font-mono text-right tabular-nums">{b.baseFeeGwei} Gwei</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'txs' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0F141D] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Tx Hash</th>
                  <th className="py-2.5 px-4 font-medium">Method</th>
                  <th className="py-2.5 px-4 font-medium">Block</th>
                  <th className="py-2.5 px-4 font-medium">From</th>
                  <th className="py-2.5 px-4 font-medium">To / Contract</th>
                  <th className="py-2.5 px-4 font-medium text-right">Value</th>
                  <th className="py-2.5 px-4 font-medium text-right">Gas Used</th>
                  <th className="py-2.5 px-4 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredTxs.map((tx) => (
                  <tr
                    key={tx.hash}
                    onClick={() => setSelectedTx(tx)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono text-blue-600 dark:text-blue-400 font-medium">{shortenHex(tx.hash, 6, 4)}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-800 dark:text-slate-200">{tx.method}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">#{tx.blockNumber}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300">{shortenHex(tx.from)}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {tx.to ? shortenHex(tx.to) : `Create: ${tx.contractName ?? shortenHex(tx.contractAddress ?? '')}`}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-right tabular-nums">{tx.valueEth} ETH</td>
                    <td className="py-2.5 px-4 font-mono text-right tabular-nums">{tx.gasUsed.toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right">
                      <span className={`font-medium ${tx.status === 'success' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {tx.status === 'success' ? 'Success' : 'Reverted'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'internal' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0F141D] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Parent Tx</th>
                  <th className="py-2.5 px-4 font-medium">Type</th>
                  <th className="py-2.5 px-4 font-medium">From</th>
                  <th className="py-2.5 px-4 font-medium">To</th>
                  <th className="py-2.5 px-4 font-medium">Trace Note</th>
                  <th className="py-2.5 px-4 font-medium text-right">Gas Used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {allInternalTxs.map((itx) => (
                  <tr key={itx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-4 font-mono text-blue-600 dark:text-blue-400">{shortenHex(itx.parentTxHash)}</td>
                    <td className="py-2.5 px-4 font-mono font-semibold">{itx.type} (d={itx.depth})</td>
                    <td className="py-2.5 px-4 font-mono">{shortenHex(itx.from)}</td>
                    <td className="py-2.5 px-4 font-mono">{shortenHex(itx.to)}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{itx.note}</td>
                    <td className="py-2.5 px-4 font-mono text-right tabular-nums">{itx.gasUsed.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {(tab === 'erc20' || tab === 'nft') && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0F141D] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Tx Hash</th>
                  <th className="py-2.5 px-4 font-medium">Block</th>
                  <th className="py-2.5 px-4 font-medium">Token</th>
                  <th className="py-2.5 px-4 font-medium">From</th>
                  <th className="py-2.5 px-4 font-medium">To</th>
                  <th className="py-2.5 px-4 font-medium text-right">{tab === 'erc20' ? 'Amount' : 'Token ID'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {(tab === 'erc20' ? erc20Transfers : nftTransfers).map((tr) => (
                  <tr key={tr.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-4 font-mono text-blue-600 dark:text-blue-400">{shortenHex(tr.txHash)}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums">#{tr.blockNumber}</td>
                    <td className="py-2.5 px-4 font-medium">{tr.tokenName} ({tr.tokenSymbol})</td>
                    <td className="py-2.5 px-4 font-mono">{shortenHex(tr.from)}</td>
                    <td className="py-2.5 px-4 font-mono">{shortenHex(tr.to)}</td>
                    <td className="py-2.5 px-4 font-mono text-right tabular-nums">
                      {tab === 'erc20' ? `${Number(tr.amountOrTokenId).toLocaleString()} ${tr.tokenSymbol}` : `#${tr.amountOrTokenId}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'events' && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {allLogs.map((log) => (
                <div key={log.id} className="p-4 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {log.contractName}.{log.eventName} · Block #{log.blockNumber}
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">{shortenHex(log.txHash, 8, 6)}</span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">Signature: {log.signature}</div>
                  <div className="p-2 rounded bg-slate-50 dark:bg-[#0B0E14] font-mono text-[11px] text-slate-700 dark:text-slate-300 overflow-x-auto">
                    {JSON.stringify(log.data)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Etherscan-style Contract Detail Modal */}
      {selectedContract && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Contract Details"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedContract(null);
          }}
        >
          <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div>
                <h2 className="text-base font-semibold">
                  {selectedContract.name} <span className="text-xs font-normal text-emerald-600 dark:text-emerald-400">· Verified Contract</span>
                </h2>
                <p className="text-xs font-mono text-slate-500 mt-0.5">{selectedContract.address}</p>
              </div>
              <button type="button" onClick={() => setSelectedContract(null)} aria-label="Close contract detail" className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 px-4 border-b border-slate-200 dark:border-slate-800 text-xs overflow-x-auto shrink-0">
              {([
                ['overview', 'Overview'],
                ['bytecode', 'Creation & Bytecode Analysis'],
                ['abi', 'ABI'],
                ['source', 'Source Code'],
                ['txs', 'Transactions'],
                ['write', 'Write Contract'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setContractSubTab(id)}
                  className={`px-3 py-2.5 font-medium border-b-2 whitespace-nowrap ${
                    contractSubTab === id
                      ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {contractSubTab === 'overview' && (
                <div className="space-y-2.5 text-xs">
                  {[
                    ['Contract Address', selectedContract.address],
                    ['Creator', selectedContract.creator],
                    ['Creation Tx Hash', selectedContract.deployTxHash],
                    ['Deployed Block', `#${selectedContract.blockNumber}`],
                    ['Code Hash (keccak256)', selectedContract.codeHash],
                    ['Compiler Version', `solc ${selectedContract.compilerVersion}`],
                    ['Optimizer', selectedContract.optimizerEnabled ? `Enabled (${selectedContract.optimizerRuns} runs)` : 'Disabled'],
                    ['Balance', `${selectedContract.balanceEth} ETH`],
                    ['Creation Bytecode Size', `${Math.floor(selectedContract.bytecode.length / 2).toLocaleString()} bytes`],
                    ['Runtime Bytecode Size', `${Math.floor(selectedContract.deployedBytecode.length / 2).toLocaleString()} bytes`],
                  ].map(([k, v]) => (
                    <div key={k} className="grid grid-cols-1 sm:grid-cols-3 gap-1 pb-2 border-b border-slate-100 dark:border-slate-800/70">
                      <span className="text-slate-500">{k}</span>
                      <span className="sm:col-span-2 font-mono break-all">{v}</span>
                    </div>
                  ))}
                </div>
              )}

              {contractSubTab === 'bytecode' && (
                <BytecodeInspector
                  contractName={selectedContract.name}
                  creationBytecode={selectedContract.bytecode}
                  runtimeBytecode={selectedContract.deployedBytecode}
                  opcodes={selectedContract.deployedOpcodes || selectedContract.opcodes}
                  methodIdentifiers={selectedContract.methodIdentifiers}
                  storageLayout={selectedContract.storageLayout}
                  compilerVersion={selectedContract.compilerVersion}
                  evmVersion={selectedContract.evmVersion}
                />
              )}

              {contractSubTab === 'abi' && (
                <pre className="p-3 rounded-lg bg-slate-100 dark:bg-[#0B0E14] font-mono text-[11px] overflow-auto max-h-96">
                  {JSON.stringify(selectedContract.abi, null, 2)}
                </pre>
              )}

              {contractSubTab === 'source' && (
                <pre className="p-3 rounded-lg bg-slate-100 dark:bg-[#0B0E14] font-mono text-[11px] overflow-auto max-h-96">
                  {selectedContract.sourceCode || `// Source file: ${selectedContract.file}`}
                </pre>
              )}

              {contractSubTab === 'txs' && (
                <div className="space-y-1.5 text-xs">
                  {chain.transactions
                    .filter(
                      (t) =>
                        t.contractAddress?.toLowerCase() === selectedContract.address.toLowerCase() ||
                        t.to?.toLowerCase() === selectedContract.address.toLowerCase(),
                    )
                    .map((t) => (
                      <button
                        key={t.hash}
                        type="button"
                        onClick={() => { setSelectedContract(null); setSelectedTx(t); }}
                        className="w-full flex items-center justify-between p-2.5 rounded border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 font-mono text-[11px]"
                      >
                        <span className="text-blue-600 dark:text-blue-400">{shortenHex(t.hash)} · {t.method}</span>
                        <span>Block #{t.blockNumber} · {t.gasUsed.toLocaleString()} gas</span>
                      </button>
                    ))}
                </div>
              )}

              {contractSubTab === 'write' && (
                <div className="space-y-3">
                  {selectedContract.abi
                    .filter((i) => i.type === 'function' && i.name && i.stateMutability !== 'view' && i.stateMutability !== 'pure')
                    .map((fn) => {
                      const key = `${selectedContract.address}-${fn.name}`;
                      return (
                        <div key={key} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold min-w-[120px]">{fn.name}</span>
                          <input
                            type="text"
                            value={writeArgs[key] ?? ''}
                            onChange={(e) => setWriteArgs((p) => ({ ...p, [key]: e.target.value }))}
                            placeholder={fn.inputs?.map((i) => `${i.name}:${i.type}`).join(', ') || 'no args'}
                            className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onCallContract({
                                contractAddress: selectedContract.address,
                                methodName: fn.name!,
                                args: (writeArgs[key] ?? '').split(',').map((s) => s.trim()).filter(Boolean),
                                valueEth: fn.stateMutability === 'payable' ? '1.0' : '0',
                              })
                            }
                            className="px-3 py-1.5 text-xs font-semibold rounded bg-blue-600 hover:bg-blue-700 text-white"
                          >
                            Write
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Block Detail Modal */}
      {selectedBlock && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Block Details"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedBlock(null);
          }}
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold">Block #{selectedBlock.number} Details</h2>
              <button type="button" onClick={() => setSelectedBlock(null)} aria-label="Close block details" className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-xs">
              {[
                ['Block Hash', selectedBlock.hash],
                ['Parent Hash', selectedBlock.parentHash],
                ['Timestamp', new Date(selectedBlock.timestamp).toISOString()],
                ['Miner / Fee Recipient', selectedBlock.miner],
                ['Transactions', `${selectedBlock.txHashes.length} tx(s)`],
                ['Gas Used / Limit', `${selectedBlock.gasUsed.toLocaleString()} / ${selectedBlock.gasLimit.toLocaleString()} (${((selectedBlock.gasUsed / selectedBlock.gasLimit) * 100).toFixed(2)}%)`],
                ['Base Fee Per Gas', `${selectedBlock.baseFeeGwei} Gwei`],
                ['Burnt Fees', `${((selectedBlock.gasUsed * selectedBlock.baseFeeGwei) / 1e9).toFixed(8)} ETH`],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-1 sm:grid-cols-3 gap-1 pb-2 border-b border-slate-100 dark:border-slate-800/70">
                  <span className="text-slate-500">{k}</span>
                  <span className="sm:col-span-2 font-mono break-all">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Account Detail Modal */}
      {selectedAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Account Overview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedAccount(null);
          }}
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold">{selectedAccount.label} · EOA Overview</h2>
              <button type="button" onClick={() => setSelectedAccount(null)} aria-label="Close account detail" className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-xs">
              {[
                ['Address', selectedAccount.address],
                ['ETH Balance', `${selectedAccount.balanceEth} ETH`],
                ['Nonce (Tx Count)', String(selectedAccount.nonce)],
                ['Account Type', 'Externally Owned Account (EOA)'],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-1 sm:grid-cols-3 gap-1 pb-2 border-b border-slate-100 dark:border-slate-800/70">
                  <span className="text-slate-500">{k}</span>
                  <span className="sm:col-span-2 font-mono break-all">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Transaction Receipt Modal */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Transaction Receipt Details"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTx(null);
          }}
        >
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                {selectedTx.status === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-500" />
                )}
                <h2 className="text-sm font-semibold">Transaction Receipt · Block #{selectedTx.blockNumber}</h2>
              </div>
              <button type="button" onClick={() => setSelectedTx(null)} aria-label="Close receipt" className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {[
                ['Transaction Hash', selectedTx.hash],
                ['Status', selectedTx.status === 'success' ? 'Success (0x1)' : `Reverted: ${selectedTx.errorReason ?? 'Unknown'}`],
                ['Block & Confirmations', `#${selectedTx.blockNumber} (${Math.max(1, (latestBlock?.number ?? 0) - selectedTx.blockNumber + 1)} confirmations)`],
                ['From', selectedTx.from],
                ['Value', `${selectedTx.valueEth} ETH`],
                ['Transaction Fee', `${((selectedTx.gasUsed * selectedTx.gasPriceGwei) / 1e9).toFixed(8)} ETH`],
                ['Gas Used / Limit', `${selectedTx.gasUsed.toLocaleString()} / ${selectedTx.gasLimit.toLocaleString()} (${((selectedTx.gasUsed / selectedTx.gasLimit) * 100).toFixed(1)}%)`],
                ['Gas Price / Nonce', `${selectedTx.gasPriceGwei} Gwei · Nonce ${selectedTx.nonce}`],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-1 sm:grid-cols-3 gap-1 pb-2.5 border-b border-slate-100 dark:border-slate-800/70">
                  <span className="text-slate-500 dark:text-slate-400">{k}</span>
                  <span className="sm:col-span-2 font-mono break-all text-slate-900 dark:text-slate-100">{v}</span>
                </div>
              ))}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 pb-2.5 border-b border-slate-100 dark:border-slate-800/70">
                <span className="text-slate-500 dark:text-slate-400">To / Contract</span>
                <button
                  type="button"
                  onClick={() => {
                    const addr = selectedTx.to ?? selectedTx.contractAddress;
                    setSelectedTx(null);
                    openContractByAddress(addr);
                  }}
                  className="sm:col-span-2 text-left font-mono break-all text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {selectedTx.to ?? `Contract Created: ${selectedTx.contractAddress} (Inspect Bytecode)`}
                </button>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400 mb-1">Decoded Input</div>
                <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] font-mono text-[11px]">{selectedTx.decodedInput}</div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400 mb-1">Input Data (Hex)</div>
                <div className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] font-mono text-[11px] break-all">{selectedTx.inputHex}</div>
              </div>
              {selectedTx.logs.length > 0 && (
                <div>
                  <div className="text-slate-500 dark:text-slate-400 mb-1">Event Logs ({selectedTx.logs.length})</div>
                  <div className="space-y-1.5">
                    {selectedTx.logs.map((l) => (
                      <div key={l.id} className="p-2.5 rounded bg-slate-100 dark:bg-[#0B0E14] font-mono text-[11px]">
                        <div className="font-semibold text-blue-500">{l.eventName}</div>
                        <div className="mt-1 break-all">{JSON.stringify(l.data)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
