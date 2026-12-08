import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet
} from 'lucide-react';
import {
  auditMintAgainstRegistry,
  buildShareableTruthReceipt,
  evaluateAssetParity,
  type AssetCategory,
  type VerifiedAssetEntry
} from './engine/parityEngine';
import { CURATED_SOLANA_ASSETS, fetchLiveCoinGeckoSolanaFeed } from './engine/coingeckoClient';
import {
  buildJupiterSafeSwapUrl,
  connectSolanaBrowserWallet,
  DEMO_WALLET_PRESETS,
  scanSolanaWallet,
  type WalletScanResult
} from './engine/solanaClient';
import { ParityCurveCanvas } from './components/ParityCurveCanvas';

type FilterTab = 'all' | AssetCategory;
type RightTab = 'imposter' | 'wallet' | 'receipt';

export function App() {
  const [assets, setAssets] = useState<VerifiedAssetEntry[]>(CURATED_SOLANA_ASSETS);
  const [selectedId, setSelectedId] = useState<string>(CURATED_SOLANA_ASSETS[0].id);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [userTradeUsd, setUserTradeUsd] = useState<number>(4000);

  const [liveStatus, setLiveStatus] = useState<string>('Syncing live CoinGecko API...');
  const [liveConnected, setLiveConnected] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);

  // BYO CoinGecko Analyst API Key (stored strictly in localStorage, never in repo)
  const [showKeyModal, setShowKeyModal] = useState<boolean>(false);
  const [apiKeyInput, setApiKeyInput] = useState<string>(() => {
    try {
      return localStorage.getItem('veritail_cg_api_key') ?? '';
    } catch {
      return '';
    }
  });

  // Right panel tabs
  const [rightTab, setRightTab] = useState<RightTab>('imposter');

  // Imposter Mint Inspector state
  const [mintInput, setMintInput] = useState<string>(CURATED_SOLANA_ASSETS[0].officialMint);
  const [claimedSymbol, setClaimedSymbol] = useState<string>('NVDAx');

  // Solana Wallet Guard state
  const [walletInput, setWalletInput] = useState<string>(DEMO_WALLET_PRESETS[0].address);
  const [walletScanning, setWalletScanning] = useState<boolean>(false);
  const [walletResult, setWalletResult] = useState<WalletScanResult | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [copiedReceipt, setCopiedReceipt] = useState<boolean>(false);

  const syncCoinGeckoFeed = async (overrideKey?: string) => {
    setSyncing(true);
    const keyToUse = overrideKey !== undefined ? overrideKey : apiKeyInput;
    const res = await fetchLiveCoinGeckoSolanaFeed(keyToUse);
    setAssets(res.assets);
    setLiveConnected(res.liveConnected);
    setLiveStatus(
      res.liveConnected
        ? `${res.sourceLabel} • +${res.livePoolCount} Live Solana Pools`
        : 'Verified Solana xStocks & Pool Snapshot (Click Sync to retry live)'
    );
    setSyncing(false);
  };

  useEffect(() => {
    void syncCoinGeckoFeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredAssets = useMemo(() => {
    if (filter === 'all') return assets;
    return assets.filter((a) => a.category === filter);
  }, [assets, filter]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedId) ?? assets[0],
    [assets, selectedId]
  );

  const evaluation = useMemo(
    () => evaluateAssetParity(selectedAsset, userTradeUsd),
    [selectedAsset, userTradeUsd]
  );

  const imposterAudit = useMemo(
    () => auditMintAgainstRegistry(mintInput, assets, claimedSymbol),
    [mintInput, assets, claimedSymbol]
  );

  const truthReceipt = useMemo(
    () => buildShareableTruthReceipt(selectedAsset, evaluation),
    [selectedAsset, evaluation]
  );

  const handleSelectAsset = (asset: VerifiedAssetEntry) => {
    setSelectedId(asset.id);
    setMintInput(asset.officialMint);
    setClaimedSymbol(asset.symbol);
    const ev = evaluateAssetParity(asset, userTradeUsd);
    if (ev.optimalTradeUsd >= 250 && !asset.isImposterDemo) {
      setUserTradeUsd(Math.min(50000, Math.max(250, ev.optimalTradeUsd)));
    }
  };

  const handleConnectWallet = async () => {
    setWalletError(null);
    try {
      const { address } = await connectSolanaBrowserWallet();
      setWalletInput(address);
      setRightTab('wallet');
      setWalletScanning(true);
      const scan = await scanSolanaWallet(address, assets);
      setWalletResult(scan);
      setWalletScanning(false);
    } catch (err) {
      setRightTab('wallet');
      setWalletError(err instanceof Error ? err.message : 'Wallet connection unavailable');
    }
  };

  const handleScanWallet = async (addrOverride?: string) => {
    const target = (addrOverride ?? walletInput).trim();
    if (!target) return;
    setWalletError(null);
    setWalletScanning(true);
    const scan = await scanSolanaWallet(target, assets);
    setWalletResult(scan);
    setWalletScanning(false);
  };

  const handleSaveApiKey = () => {
    try {
      if (apiKeyInput.trim()) localStorage.setItem('veritail_cg_api_key', apiKeyInput.trim());
      else localStorage.removeItem('veritail_cg_api_key');
    } catch {
      // ignore
    }
    setShowKeyModal(false);
    void syncCoinGeckoFeed(apiKeyInput);
  };

  const handleCopyReceipt = async () => {
    try {
      await navigator.clipboard.writeText(truthReceipt);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2000);
    } catch {
      setCopiedReceipt(false);
    }
  };

  const handleDownloadReceipt = () => {
    const blob = new Blob([truthReceipt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `veritail-coingecko-receipt-${selectedAsset.symbol.toLowerCase()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const jupUrl = buildJupiterSafeSwapUrl(selectedAsset, evaluation.direction);
  const swapBlocked = evaluation.verdict === 'IMPOSTER_BLOCKED' || evaluation.verdict === 'FAKE_ARB_TRAP';

  return (
    <div className="min-h-screen bg-[#050911] text-slate-100 flex flex-col">
      {/* Top Institutional Header with Mandatory CoinGecko API Attribution */}
      <header className="border-b border-emerald-500/20 bg-[#070D19]/95 backdrop-blur-md px-5 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl vt-primary-btn flex items-center justify-center font-black shadow-lg">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-black tracking-tight bg-gradient-to-r from-lime-300 via-emerald-300 to-purple-300 bg-clip-text text-transparent">
                VERITAIL
              </h1>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-lime-500/15 border border-lime-400/40 text-lime-300">
                Data by CoinGecko API
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/15 border border-purple-400/35 text-purple-300">
                Solana xStocks &amp; Long-Tail Guard
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Cross-Venue Parity, Closed-Form Optimal Size (Q*), Anti-Imposter Mint &amp; MEV Safe-Slippage Terminal
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 ${
              liveConnected
                ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-300'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${liveConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            {liveStatus}
          </div>

          <button
            type="button"
            onClick={() => void syncCoinGeckoFeed()}
            disabled={syncing}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
            title="Refresh Live CoinGecko Feed"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-lime-500/35 text-xs font-semibold text-lime-200 flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 text-lime-400" />
            {apiKeyInput ? 'Analyst Key Active' : 'CoinGecko API Key'}
          </button>

          <button
            type="button"
            onClick={() => void handleConnectWallet()}
            className="px-3.5 py-1.5 rounded-lg vt-primary-btn text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5" />
            Connect Solana Wallet
          </button>
        </div>
      </header>

      {/* Main 3-Column Terminal */}
      <main className="flex-1 grid grid-cols-1 xl:grid-cols-[310px_minmax(0,1fr)_370px] gap-4 p-4 max-w-[1680px] w-full mx-auto">
        {/* LEFT RAIL: Solana xStocks & Long-Tail Cross-Venue Radar */}
        <aside className="vt-glass rounded-2xl p-3.5 flex flex-col gap-3 max-h-[820px]">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-lime-300 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" /> Solana Parity Radar
            </h2>
            <span className="text-[10px] text-slate-400">{filteredAssets.length} pools</span>
          </div>

          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 text-[10px] font-bold">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'xstock', label: 'xStocks' },
                { id: 'defi', label: 'DeFi' },
                { id: 'longtail', label: 'Long-Tail' }
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  filter === f.id
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
            {filteredAssets.map((a) => {
              const ev = evaluateAssetParity(a, 2500);
              const active = a.id === selectedAsset.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => handleSelectAsset(a)}
                  className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500/12 border-emerald-400/65 shadow-[0_0_16px_rgba(20,241,149,0.12)]'
                      : 'bg-slate-900/65 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-white">{a.symbol}</span>
                      {a.isLiveFromApi && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                          LIVE
                        </span>
                      )}
                      {a.marketSession === 'WEEKEND_DEPEG' && !a.isImposterDemo && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold">
                          WKND
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        ev.verdict === 'VERIFIED_EDGE'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : ev.verdict === 'IMPOSTER_BLOCKED'
                            ? 'bg-rose-500/25 text-rose-300'
                            : ev.verdict === 'FAKE_ARB_TRAP'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {ev.verdict === 'VERIFIED_EDGE'
                        ? 'EDGE'
                        : ev.verdict === 'IMPOSTER_BLOCKED'
                          ? 'IMPOSTER'
                          : ev.verdict === 'FAKE_ARB_TRAP'
                            ? 'TRAP'
                            : 'PARITY'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{a.name}</div>
                  <div className="flex items-center justify-between text-[11px] font-mono mt-1.5">
                    <span className="text-slate-200">
                      ${a.dexPriceUsd < 1 ? a.dexPriceUsd.toFixed(5) : a.dexPriceUsd.toFixed(2)}
                    </span>
                    <span className={ev.spreadPct >= 0 ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                      {ev.spreadPct >= 0 ? '+' : ''}
                      {ev.spreadPct}% vs CG
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800 flex items-center justify-between">
            <span>Attribution:</span>
            <span className="text-lime-400 font-bold">Data by CoinGecko API</span>
          </div>
        </aside>

        {/* CENTERPIECE: Cross-Venue Truth Banner + 60fps Optimal Q* Curve + Safe Execution */}
        <section className="flex flex-col gap-3.5">
          {/* Asset Verdict Header Card */}
          <div
            className={`vt-glass rounded-2xl p-4 border ${
              evaluation.verdict === 'IMPOSTER_BLOCKED'
                ? 'border-rose-500/60 bg-rose-950/20'
                : evaluation.verdict === 'FAKE_ARB_TRAP'
                  ? 'border-amber-500/50 bg-amber-950/15'
                  : 'border-emerald-400/35'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-black text-white">
                    {selectedAsset.symbol} <span className="text-sm font-medium text-slate-400">• {selectedAsset.name}</span>
                  </h2>
                  <span
                    className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${
                      evaluation.verdict === 'VERIFIED_EDGE'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : evaluation.verdict === 'IMPOSTER_BLOCKED'
                          ? 'bg-rose-500/25 text-rose-200 border border-rose-400/60'
                          : evaluation.verdict === 'FAKE_ARB_TRAP'
                            ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                            : 'bg-slate-800 text-slate-200'
                    }`}
                  >
                    {evaluation.verdict === 'VERIFIED_EDGE'
                      ? '✓ VERIFIED CROSS-VENUE EDGE'
                      : evaluation.verdict === 'IMPOSTER_BLOCKED'
                        ? '🚨 IMPOSTER CLONE BLOCKED'
                        : evaluation.verdict === 'FAKE_ARB_TRAP'
                          ? '⚠ FAKE ARB TRAP (THIN / WASH)'
                          : '● AT COINGECKO PARITY'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400 mt-1 break-all">
                  Solana Mint: <span className="text-slate-200">{selectedAsset.officialMint}</span> • Pool: {selectedAsset.dexName}
                </div>
              </div>

              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">CoinGecko Truth Score</div>
                <div
                  className={`text-2xl font-black font-mono ${
                    evaluation.trustScore >= 75
                      ? 'text-emerald-400'
                      : evaluation.trustScore >= 45
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }`}
                >
                  {evaluation.trustScore}/100
                </div>
              </div>
            </div>

            {/* 4 Key Institutional Telemetry KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3.5">
              <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800">
                <div className="text-[10px] text-slate-400">Solana DEX vs CoinGecko Ref</div>
                <div className="text-sm font-black font-mono text-white mt-0.5">
                  ${selectedAsset.dexPriceUsd < 1 ? selectedAsset.dexPriceUsd.toFixed(5) : selectedAsset.dexPriceUsd.toFixed(2)}{' '}
                  <span className={evaluation.spreadPct >= 0 ? 'text-amber-300 text-xs' : 'text-emerald-300 text-xs'}>
                    ({evaluation.spreadPct >= 0 ? '+' : ''}
                    {evaluation.spreadPct}%)
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800">
                <div className="text-[10px] text-slate-400">Optimal Size (Q*) / Max Edge</div>
                <div className="text-sm font-black font-mono text-amber-300 mt-0.5">
                  ${evaluation.optimalTradeUsd.toLocaleString()}{' '}
                  <span className="text-emerald-300 text-xs">(+${evaluation.maxNetProfitUsd.toFixed(1)})</span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800">
                <div className="text-[10px] text-slate-400">MEV Safe Max Slippage</div>
                <div className="text-sm font-black font-mono text-sky-300 mt-0.5">
                  {evaluation.safeMaxSlippageBps} bps{' '}
                  <span className="text-slate-400 text-xs">({(evaluation.safeMaxSlippageBps / 100).toFixed(2)}%)</span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800">
                <div className="text-[10px] text-slate-400">Pool Depth / Wash Risk</div>
                <div className="text-sm font-black font-mono text-white mt-0.5">
                  ${Math.round(selectedAsset.liquidityUsd / 1000).toLocaleString()}K{' '}
                  <span
                    className={`text-xs ${
                      evaluation.washTradeRisk === 'LOW'
                        ? 'text-emerald-400'
                        : evaluation.washTradeRisk === 'ELEVATED'
                          ? 'text-amber-300'
                          : 'text-rose-400'
                    }`}
                  >
                    ({evaluation.washTradeRisk})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 60fps Optimal Trade-Size Q* Curve Canvas */}
          <ParityCurveCanvas
            asset={selectedAsset}
            evaluation={evaluation}
            onSelectTradeSize={(usd) => setUserTradeUsd(usd)}
          />

          {/* Interactive Order Sizer & Safe Jupiter Execution Guard */}
          <div className="vt-glass rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <ArrowRightLeft className="w-4 h-4 text-emerald-400" />
                Order Size Simulator:{' '}
                <span className="font-mono text-white text-sm">${userTradeUsd.toLocaleString()}</span>
                <span className="text-slate-400 font-normal">
                  • Impact: <strong className="text-amber-300">{evaluation.userPriceImpactPct}%</strong> • Split:{' '}
                  <strong className="text-sky-300">{evaluation.recommendedTranches} tranche(s)</strong>
                </span>
              </div>

              <button
                type="button"
                disabled={evaluation.optimalTradeUsd <= 0 || selectedAsset.isImposterDemo}
                onClick={() => setUserTradeUsd(Math.max(250, evaluation.optimalTradeUsd))}
                className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 border border-amber-400/45 text-xs font-bold text-amber-200 flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" /> Snap to Optimal Q*
              </button>
            </div>

            <input
              type="range"
              min={250}
              max={Math.max(25000, evaluation.optimalTradeUsd * 2)}
              step={250}
              value={userTradeUsd}
              onChange={(e) => setUserTradeUsd(Number(e.target.value))}
              className="w-full accent-emerald-400 cursor-pointer"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs">
                <span className="text-slate-400">Net Profit at ${userTradeUsd.toLocaleString()}: </span>
                <span
                  className={`font-mono font-black text-base ${
                    evaluation.userNetProfitUsd > 0 && !swapBlocked ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {evaluation.userNetProfitUsd >= 0 ? '+' : '-'}${Math.abs(evaluation.userNetProfitUsd).toFixed(2)} USD
                </span>
              </div>

              {swapBlocked ? (
                <div className="px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-400/50 text-xs font-extrabold text-rose-200 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-rose-400" />
                  Jupiter Route Blocked — {evaluation.verdict === 'IMPOSTER_BLOCKED' ? 'Imposter Mint' : 'Fake-Arb Trap'}
                </div>
              ) : (
                <a
                  href={jupUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl vt-primary-btn text-xs font-extrabold flex items-center gap-1.5"
                >
                  Execute Safe Swap on Jupiter ({evaluation.safeMaxSlippageBps} bps)
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {evaluation.flags.length > 0 && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800/80">
                {evaluation.flags.map((f) => (
                  <div key={f} className="text-[11px] text-amber-200/90 flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT RAIL: Imposter Mint Shield, Solana Wallet Guard & Shareable Truth Receipt */}
        <aside className="vt-glass rounded-2xl p-3.5 flex flex-col gap-3 max-h-[820px] overflow-y-auto">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-bold">
            {[
              { id: 'imposter', label: 'Mint Shield' },
              { id: 'wallet', label: 'Wallet Guard' },
              { id: 'receipt', label: 'Truth Card' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRightTab(t.id as RightTab)}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  rightTab === t.id
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: ANTI-IMPOSTER MINT VERIFIER */}
          {rightTab === 'imposter' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl p-3 bg-slate-950/75 border border-slate-800 flex flex-col gap-2">
                <div className="text-xs font-bold text-lime-300 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5" /> Verify Any Solana xStock / SPL Mint
                </div>
                <input
                  type="text"
                  value={mintInput}
                  onChange={(e) => setMintInput(e.target.value)}
                  placeholder="Paste Solana Mint Address..."
                  className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white"
                />
                <input
                  type="text"
                  value={claimedSymbol}
                  onChange={(e) => setClaimedSymbol(e.target.value)}
                  placeholder="Claimed Ticker (optional, e.g. NVDAx)"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
                />
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const legit = assets.find((a) => a.id === 'nvdax-official');
                      if (legit) {
                        setMintInput(legit.officialMint);
                        setClaimedSymbol('NVDAx');
                      }
                    }}
                    className="py-1.5 px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-[11px] font-bold text-emerald-300 cursor-pointer"
                  >
                    Test Official NVDAx
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const fake = assets.find((a) => a.id === 'nvdax-imposter-demo');
                      if (fake) {
                        setMintInput(fake.officialMint);
                        setClaimedSymbol('NVDAx');
                      }
                    }}
                    className="py-1.5 px-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-[11px] font-bold text-rose-300 cursor-pointer"
                  >
                    Test Scam Clone NVDAx
                  </button>
                </div>
              </div>

              <div
                className={`rounded-xl p-3.5 border ${
                  imposterAudit.status === 'COINGECKO_VERIFIED'
                    ? 'bg-emerald-950/30 border-emerald-400/50'
                    : imposterAudit.status === 'IMPOSTER_CLONE'
                      ? 'bg-rose-950/35 border-rose-400/60'
                      : 'bg-amber-950/25 border-amber-400/45'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-black text-white">
                  {imposterAudit.status === 'COINGECKO_VERIFIED' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <span>{imposterAudit.headline}</span>
                </div>
                <p className="text-[11px] text-slate-300 mt-1.5 leading-relaxed">{imposterAudit.detail}</p>
              </div>

              <div className="rounded-xl p-3 bg-slate-900/70 border border-slate-800 text-[11px] flex flex-col gap-1.5">
                <div className="font-bold text-slate-200 uppercase tracking-wider text-[10px]">
                  Wash-Trading &amp; Liquidity Forensics
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">24h Volume / Liquidity Ratio:</span>
                  <span className="font-mono font-bold text-white">{evaluation.volToLiqRatio}x</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">24h Buy / Sell Symmetry:</span>
                  <span className="font-mono font-bold text-sky-300">{Math.round(evaluation.buySellBalance * 100)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Wash-Trade Risk Score:</span>
                  <span className="font-mono font-bold text-amber-300">{evaluation.washScore}/100 ({evaluation.washTradeRisk})</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SOLANA WALLET GUARD (PHANTOM + RPC IMPOSTER & SELL-INTO-PREMIUM) */}
          {rightTab === 'wallet' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl p-3 bg-slate-950/75 border border-purple-500/30 flex flex-col gap-2">
                <div className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5" /> Solana Wallet Imposter &amp; Premium Scanner
                </div>
                <input
                  type="text"
                  value={walletInput}
                  onChange={(e) => setWalletInput(e.target.value)}
                  placeholder="Paste Solana Wallet Address..."
                  className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white"
                />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleScanWallet()}
                    disabled={walletScanning}
                    className="flex-1 py-2 px-3 rounded-lg vt-primary-btn text-xs font-extrabold cursor-pointer"
                  >
                    {walletScanning ? 'Scanning Solana RPC...' : 'Scan Wallet Holdings'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {DEMO_WALLET_PRESETS.map((p) => (
                    <button
                      key={p.address}
                      type="button"
                      onClick={() => {
                        setWalletInput(p.address);
                        void handleScanWallet(p.address);
                      }}
                      className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                {walletError && <p className="text-[11px] text-amber-300">{walletError}</p>}
              </div>

              {walletResult && (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                    <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                      <div className="text-[10px] text-slate-400">SOL Balance</div>
                      <div className="font-mono font-bold text-white">{walletResult.solBalance}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-rose-950/30 border border-rose-500/35">
                      <div className="text-[10px] text-rose-300">Imposters</div>
                      <div className="font-mono font-black text-rose-400">{walletResult.imposterCount}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-amber-950/30 border border-amber-500/35">
                      <div className="text-[10px] text-amber-300">Sell Premiums</div>
                      <div className="font-mono font-black text-amber-300">{walletResult.premiumAlertsCount}</div>
                    </div>
                  </div>

                  {walletResult.holdings.map((h) => (
                    <div
                      key={`${h.mint}-${h.symbol}`}
                      className={`p-2.5 rounded-xl border text-xs ${
                        h.status === 'IMPOSTER_CLONE'
                          ? 'bg-rose-950/30 border-rose-500/50'
                          : h.sellIntoPremiumPct !== null
                            ? 'bg-amber-950/20 border-amber-400/45'
                            : 'bg-slate-900/75 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-white">
                          {h.symbol} <span className="text-slate-400 font-normal">({h.uiAmount})</span>
                        </span>
                        <span className="font-mono text-slate-200">${h.estimatedUsd.toLocaleString()}</span>
                      </div>
                      {h.warning && <div className="text-[11px] mt-1 font-semibold text-amber-200">{h.warning}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SHAREABLE COINGECKO TRUTH RECEIPT */}
          {rightTab === 'receipt' && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Share a verifiable pre-trade receipt in Telegram or X/Twitter proving official mint authenticity, optimal
                order size <strong className="text-white">Q*</strong>, and safe slippage bounds — powered by{' '}
                <strong className="text-lime-400">CoinGecko API</strong>.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyReceipt()}
                  className="flex-1 py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-bold text-emerald-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedReceipt ? <CheckCircle2 className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                  {copiedReceipt ? 'Copied Truth Card!' : 'Copy Truth Card'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> .TXT
                </button>
              </div>
              <pre className="p-3 rounded-xl bg-slate-950 border border-lime-500/25 text-[11px] text-slate-200 font-mono whitespace-pre-wrap leading-relaxed">
                {truthReceipt}
              </pre>
            </div>
          )}
        </aside>
      </main>

      {/* BYO CoinGecko Analyst API Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="vt-glass max-w-md w-full rounded-2xl p-5 flex flex-col gap-3 border border-lime-400/40">
            <h3 className="text-base font-black text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-lime-400" /> Bring Your Own CoinGecko Analyst API Key
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Stored strictly in your browser&apos;s <code className="text-lime-300">localStorage</code> (zero keys committed
              to GitHub). Leave blank to use live public CoinGecko + GeckoTerminal Solana endpoints.
            </p>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="CG-xxxxxxxxxxxxxxxxxxxx"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white"
            />
            <div className="flex justify-end gap-2 mt-1">
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveApiKey}
                className="px-4 py-2 rounded-xl vt-primary-btn text-xs font-extrabold cursor-pointer"
              >
                Save &amp; Sync Live
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
