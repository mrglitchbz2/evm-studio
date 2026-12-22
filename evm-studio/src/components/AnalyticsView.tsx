import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bell, Plus, Trash2, Wallet } from 'lucide-react';
import type { AuditReport, GasAlertRule, GasPoint, NetworkConfig, ThemeMode } from '../types/studio';
import type { EvmChainState } from '../lib/localEvm';
import { shortenHex } from '../lib/localEvm';

interface AnalyticsViewProps {
  chain: EvmChainState;
  gasHistory: GasPoint[];
  networks: NetworkConfig[];
  auditReport: AuditReport;
  theme: ThemeMode;
  gasAlerts: GasAlertRule[];
  onAddGasAlert: (rule: Omit<GasAlertRule, 'id'>) => void;
  onRemoveGasAlert: (id: string) => void;
}

export function AnalyticsView({
  chain,
  gasHistory,
  networks,
  auditReport,
  theme,
  gasAlerts,
  onAddGasAlert,
  onRemoveGasAlert,
}: AnalyticsViewProps) {
  const [alertNetworkId, setAlertNetworkId] = useState(networks[0].id);
  const [alertCondition, setAlertCondition] = useState<'below' | 'above'>('below');
  const [alertThreshold, setAlertThreshold] = useState('15');

  const gridStroke = theme === 'dark' ? '#1E293B' : '#E2E8F0';
  const tickColor = theme === 'dark' ? '#94A3B8' : '#64748B';
  const tooltipBg = theme === 'dark' ? '#11161F' : '#FFFFFF';

  const severityData = [
    { name: 'Critical', count: auditReport.summary.Critical },
    { name: 'High', count: auditReport.summary.High },
    { name: 'Medium', count: auditReport.summary.Medium },
    { name: 'Low', count: auditReport.summary.Low },
    { name: 'Gas', count: auditReport.summary.Gas },
  ];

  // Multi-chain deployment fee estimator (assuming 950,000 gas deploy)
  const deployGas = 950_000;
  const estimateRows = networks
    .filter((n) => !n.isLocal)
    .map((n) => {
      const nativeFee = (deployGas * n.baseFeeGwei * n.gasMultiplier) / 1e9;
      return {
        name: n.name,
        chainId: n.chainId,
        baseFee: n.baseFeeGwei,
        estFee: nativeFee < 0.000001 ? nativeFee.toFixed(8) : nativeFee.toFixed(6),
        symbol: n.symbol,
        congestion: n.congestion,
      };
    });

  // Portfolio tracker: aggregate ETH, ERC20 tokens, and NFTs
  const erc20Contracts = chain.contracts.filter((c) => c.tokenMeta?.kind === 'ERC20');
  const nftContracts = chain.contracts.filter((c) => c.tokenMeta?.kind === 'ERC721');
  const totalEthHeld = chain.accounts.reduce((sum, a) => sum + Number(a.balanceEth), 0);

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-slate-50 dark:bg-[#0B0E14] p-5 space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Analytics, Gas Tracker & Portfolio
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Real-time gas monitoring, developer code quality metrics, multi-chain estimator, and asset tracker.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Real-Time Gas Price Tracker (Gwei)</h2>
              <p className="text-[11px] text-slate-500">Current base fee: {chain.baseFeeGwei} Gwei</p>
            </div>
            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">Live local feed</span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={gasHistory}>
                <defs>
                  <linearGradient id="gasBlue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: tickColor }} />
                <YAxis tick={{ fontSize: 11, fill: tickColor }} />
                <Tooltip contentStyle={{ backgroundColor: tooltipBg, borderColor: gridStroke, fontSize: 12 }} />
                <Area type="monotone" dataKey="baseFee" name="Base Fee (Gwei)" stroke="#3B82F6" strokeWidth={2} fill="url(#gasBlue)" />
                <Area type="monotone" dataKey="priorityFee" name="Priority Fee" stroke="#10B981" strokeWidth={1.5} fillOpacity={0} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] space-y-3">
          <h2 className="text-sm font-semibold">Findings Breakdown ({auditReport.contractName})</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={severityData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: tickColor }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} />
                <Tooltip contentStyle={{ backgroundColor: tooltipBg, borderColor: gridStroke, fontSize: 12 }} />
                <Bar dataKey="count" name="Count" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Multi-Chain Deploy Fee Estimator</h2>
            <span className="text-[11px] font-mono text-slate-500">950,000 gas</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 font-medium">Network</th>
                  <th className="py-2 font-medium text-right">Base Fee</th>
                  <th className="py-2 font-medium text-right">Est. Deploy</th>
                  <th className="py-2 font-medium text-right">Load</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {estimateRows.map((row) => (
                  <tr key={row.chainId}>
                    <td className="py-2 font-medium">{row.name}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{row.baseFee} Gwei</td>
                    <td className="py-2 text-right font-mono tabular-nums">{row.estFee} {row.symbol}</td>
                    <td className="py-2 text-right text-slate-500">{row.congestion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-500" />
            <h2 className="text-sm font-semibold">Gas Fee Alerts</h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const thr = Number(alertThreshold);
              if (Number.isNaN(thr) || thr <= 0) return;
              onAddGasAlert({ networkId: alertNetworkId, condition: alertCondition, thresholdGwei: thr, enabled: true });
            }}
            className="flex flex-wrap gap-2"
          >
            <select
              value={alertNetworkId}
              onChange={(e) => setAlertNetworkId(e.target.value)}
              aria-label="Alert network"
              className="flex-1 min-w-[120px] px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
            >
              {networks.map((n) => (
                <option key={n.id} value={n.id}>{n.name}</option>
              ))}
            </select>
            <select
              value={alertCondition}
              onChange={(e) => setAlertCondition(e.target.value as 'below' | 'above')}
              aria-label="Alert condition"
              className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
            >
              <option value="below">Below</option>
              <option value="above">Above</option>
            </select>
            <input
              type="number"
              value={alertThreshold}
              onChange={(e) => setAlertThreshold(e.target.value)}
              aria-label="Gas threshold Gwei"
              className="w-20 px-2 py-1.5 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0E14]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {gasAlerts.map((rule) => {
              const netName = networks.find((n) => n.id === rule.networkId)?.name ?? rule.networkId;
              return (
                <div key={rule.id} className="flex items-center justify-between py-2 text-xs">
                  <span>
                    <span className="font-medium">{netName}</span> · notify when gas is{' '}
                    <span className="font-mono">{rule.condition} {rule.thresholdGwei} Gwei</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveGasAlert(rule.id)}
                    aria-label="Delete gas alert"
                    className="p-1 text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-blue-500" />
            <h2 className="text-sm font-semibold">Local Portfolio Tracker (ETH, ERC-20 & NFTs)</h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Total Native Balance: {totalEthHeld.toFixed(2)} ETH
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 font-medium">Account</th>
                <th className="py-2 font-medium">Address</th>
                <th className="py-2 font-medium text-right">ETH</th>
                <th className="py-2 font-medium text-right">ERC-20 (SUSD)</th>
                <th className="py-2 font-medium text-right">NFTs Owned</th>
                <th className="py-2 font-medium text-right">Nonce</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {chain.accounts.map((acc) => {
                const tokenBal = erc20Contracts.reduce((sum, c) => sum + Number(c.balances[acc.address] ?? 0), 0);
                const nftBal = nftContracts.reduce((sum, c) => sum + Number(c.balances[acc.address] ?? 0), 0);
                return (
                  <tr key={acc.address}>
                    <td className="py-2 font-medium">{acc.label}</td>
                    <td className="py-2 font-mono text-slate-500">{shortenHex(acc.address, 6, 4)}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{acc.balanceEth}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{tokenBal.toLocaleString()}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{nftBal}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-500">{acc.nonce}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
