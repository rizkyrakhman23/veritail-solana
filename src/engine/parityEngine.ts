export type AssetCategory = 'xstock' | 'longtail' | 'defi';

export interface VerifiedAssetEntry {
  id: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  coingeckoId: string;
  officialMint: string;
  dexName: 'Raydium CLMM' | 'Orca Whirlpool' | 'Meteora DLMM' | 'Raydium AMM';
  poolAddress: string;
  dexPriceUsd: number;
  refPriceUsd: number; // CoinGecko Global / CEX / TradFi Reference Price
  liquidityUsd: number;
  volume24hUsd: number;
  buys24h: number;
  sells24h: number;
  poolFeeRate: number; // e.g. 0.0025 (0.25%)
  priceChange24hPct: number;
  marketSession: 'WEEKEND_DEPEG' | 'ACTIVE_24_7' | 'AFTER_HOURS';
  isLiveFromApi?: boolean;
  isImposterDemo?: boolean;
}

export interface ParityEvaluation {
  spreadPct: number; // (dex - ref) / ref * 100
  absSpreadPct: number;
  direction: 'DISCOUNT_BUY_DEX' | 'PREMIUM_SELL_DEX' | 'AT_PARITY';
  optimalTradeUsd: number; // Closed-form Q*
  maxNetProfitUsd: number;
  breakEvenTradeUsd: number;
  userTradeUsd: number;
  userPriceImpactPct: number;
  userNetProfitUsd: number;
  safeMaxSlippageBps: number; // Anti-MEV sandwich guard
  recommendedTranches: number;
  verdict: 'VERIFIED_EDGE' | 'FAKE_ARB_TRAP' | 'AT_PARITY' | 'IMPOSTER_BLOCKED';
  washTradeRisk: 'LOW' | 'ELEVATED' | 'HIGH';
  washScore: number; // 0..100
  volToLiqRatio: number;
  buySellBalance: number;
  trustScore: number; // 0..100
  flags: string[];
  curvePoints: Array<{ tradeUsd: number; netProfitUsd: number; impactPct: number }>;
}

export interface ImposterAuditResult {
  mintAddress: string;
  status: 'COINGECKO_VERIFIED' | 'IMPOSTER_CLONE' | 'UNVERIFIED_LONGTAIL';
  matchedAsset?: VerifiedAssetEntry;
  headline: string;
  detail: string;
  safeToSwap: boolean;
}

export const SOLANA_NETWORK_FEE_USD = 0.015; // Priority fee + Jito tip baseline

/**
 * Evaluates a constant-product AMM trade (x * y = k) against a CoinGecko Global Reference Price.
 * Assumes symmetric half-pool reserves (R_in = liquidityUsd / 2, R_out = (liquidityUsd / 2) / dexPriceUsd).
 */
export function simulateAmmTrade(params: {
  tradeUsd: number;
  dexPriceUsd: number;
  refPriceUsd: number;
  liquidityUsd: number;
  poolFeeRate: number;
  direction: 'DISCOUNT_BUY_DEX' | 'PREMIUM_SELL_DEX' | 'AT_PARITY';
  networkFeeUsd?: number;
}): { netProfitUsd: number; priceImpactPct: number; effectivePriceUsd: number } {
  const {
    tradeUsd,
    dexPriceUsd,
    refPriceUsd,
    liquidityUsd,
    poolFeeRate,
    direction,
    networkFeeUsd = SOLANA_NETWORK_FEE_USD
  } = params;

  if (tradeUsd <= 0 || liquidityUsd <= 0 || dexPriceUsd <= 0 || refPriceUsd <= 0) {
    return { netProfitUsd: 0, priceImpactPct: 0, effectivePriceUsd: dexPriceUsd };
  }

  const rInUsd = liquidityUsd * 0.5;
  const rOutTokens = (liquidityUsd * 0.5) / dexPriceUsd;
  const netInputUsd = tradeUsd * (1 - poolFeeRate);

  if (direction === 'PREMIUM_SELL_DEX') {
    // Selling token into overpriced DEX pool: input is tokens worth tradeUsd at refPriceUsd
    const tokensSold = tradeUsd / refPriceUsd;
    const netTokens = tokensSold * (1 - poolFeeRate);
    const usdOut = (rInUsd * netTokens) / (rOutTokens + netTokens);
    const effectivePriceUsd = usdOut / tokensSold;
    const priceImpactPct = Math.max(0, ((dexPriceUsd - effectivePriceUsd) / dexPriceUsd) * 100);
    const netProfitUsd = usdOut - tradeUsd - networkFeeUsd;
    return { netProfitUsd, priceImpactPct, effectivePriceUsd };
  }

  // Buying underpriced token on DEX pool with USDC, valuing output at CoinGecko Global Ref Price
  const tokensOut = (rOutTokens * netInputUsd) / (rInUsd + netInputUsd);
  const effectivePriceUsd = tradeUsd / Math.max(1e-12, tokensOut);
  const priceImpactPct = Math.max(0, ((effectivePriceUsd - dexPriceUsd) / dexPriceUsd) * 100);
  const refValueOut = tokensOut * refPriceUsd;
  const netProfitUsd = refValueOut - tradeUsd - networkFeeUsd;
  return { netProfitUsd, priceImpactPct, effectivePriceUsd };
}

/**
 * Closed-form optimal trade size Q* (in USD) maximizing net arbitrage profit
 * after AMM x*y=k price impact and pool fees.
 */
export function computeClosedFormOptimalSizeUsd(params: {
  dexPriceUsd: number;
  refPriceUsd: number;
  liquidityUsd: number;
  poolFeeRate: number;
  direction: 'DISCOUNT_BUY_DEX' | 'PREMIUM_SELL_DEX' | 'AT_PARITY';
}): number {
  const { dexPriceUsd, refPriceUsd, liquidityUsd, poolFeeRate, direction } = params;
  if (liquidityUsd <= 0 || dexPriceUsd <= 0 || refPriceUsd <= 0 || direction === 'AT_PARITY') {
    return 0;
  }

  const rIn = liquidityUsd * 0.5;
  const effectiveRatio =
    direction === 'DISCOUNT_BUY_DEX'
      ? (refPriceUsd / dexPriceUsd) * (1 - poolFeeRate)
      : (dexPriceUsd / refPriceUsd) * (1 - poolFeeRate);

  if (effectiveRatio <= 1) return 0;

  // Derived by setting d/dQ [ R_in * (effRatio * Q / (R_in + Q*(1-f))) - Q ] = 0
  const qStar = (rIn * (Math.sqrt(effectiveRatio) - 1)) / (1 - poolFeeRate);
  return Math.max(0, Math.min(liquidityUsd * 0.35, qStar));
}

/**
 * Complete VeriTail Truth Audit for a Solana xStock or Long-Tail asset.
 */
export function evaluateAssetParity(asset: VerifiedAssetEntry, userTradeUsd = 2500): ParityEvaluation {
  const spreadPct = asset.refPriceUsd > 0 ? ((asset.dexPriceUsd - asset.refPriceUsd) / asset.refPriceUsd) * 100 : 0;
  const absSpreadPct = Math.abs(spreadPct);
  const direction: ParityEvaluation['direction'] =
    spreadPct <= -0.35
      ? 'DISCOUNT_BUY_DEX'
      : spreadPct >= 0.35
        ? 'PREMIUM_SELL_DEX'
        : 'AT_PARITY';

  const optimalTradeUsd = computeClosedFormOptimalSizeUsd({
    dexPriceUsd: asset.dexPriceUsd,
    refPriceUsd: asset.refPriceUsd,
    liquidityUsd: asset.liquidityUsd,
    poolFeeRate: asset.poolFeeRate,
    direction
  });

  const optSim = simulateAmmTrade({
    tradeUsd: optimalTradeUsd,
    dexPriceUsd: asset.dexPriceUsd,
    refPriceUsd: asset.refPriceUsd,
    liquidityUsd: asset.liquidityUsd,
    poolFeeRate: asset.poolFeeRate,
    direction
  });

  const userSim = simulateAmmTrade({
    tradeUsd: userTradeUsd,
    dexPriceUsd: asset.dexPriceUsd,
    refPriceUsd: asset.refPriceUsd,
    liquidityUsd: asset.liquidityUsd,
    poolFeeRate: asset.poolFeeRate,
    direction
  });

  // Compute chart curve spanning 0 .. max(optimal*2.4, userTrade*1.4, 15000)
  const maxChartUsd = Math.max(10000, Math.min(120000, Math.max(optimalTradeUsd * 2.5, userTradeUsd * 1.45)));
  const curvePoints: ParityEvaluation['curvePoints'] = [];
  let breakEvenTradeUsd = 0;
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const q = (i / steps) * maxChartUsd;
    const sim = simulateAmmTrade({
      tradeUsd: q,
      dexPriceUsd: asset.dexPriceUsd,
      refPriceUsd: asset.refPriceUsd,
      liquidityUsd: asset.liquidityUsd,
      poolFeeRate: asset.poolFeeRate,
      direction
    });
    if (q > optimalTradeUsd && sim.netProfitUsd <= 0 && breakEvenTradeUsd === 0 && optSim.netProfitUsd > 0) {
      breakEvenTradeUsd = q;
    }
    curvePoints.push({
      tradeUsd: Math.round(q),
      netProfitUsd: Number(sim.netProfitUsd.toFixed(2)),
      impactPct: Number(sim.priceImpactPct.toFixed(2))
    });
  }
  if (breakEvenTradeUsd === 0 && optSim.netProfitUsd > 0) {
    breakEvenTradeUsd = optimalTradeUsd * 2.05;
  }

  // Wash-trading & Dead-pool heuristics (addressing CoinGecko 53% dead-token & wash-volume complaints)
  const volToLiqRatio = asset.liquidityUsd > 0 ? asset.volume24hUsd / asset.liquidityUsd : 0;
  const totalTx = asset.buys24h + asset.sells24h;
  const buySellBalance = totalTx > 0 ? Math.min(asset.buys24h, asset.sells24h) / Math.max(1, Math.max(asset.buys24h, asset.sells24h)) : 0;

  let washScore = 10;
  const flags: string[] = [];

  if (asset.isImposterDemo) {
    flags.push('CRITICAL: Mint address does NOT match CoinGecko Official Solana Registry (Imposter Clone).');
  }
  if (asset.liquidityUsd < 25000) {
    washScore += 42;
    flags.push(`Thin Liquidity Trap ($${Math.round(asset.liquidityUsd).toLocaleString()}): high risk of severe slippage or exit lock.`);
  }
  if (volToLiqRatio > 22) {
    washScore += 38;
    flags.push(`Wash-Trading Anomaly: 24h Volume/Liquidity ratio is ${volToLiqRatio.toFixed(1)}x (bot-inflated churn).`);
  } else if (volToLiqRatio > 10) {
    washScore += 18;
    flags.push(`Elevated Volume/Liquidity (${volToLiqRatio.toFixed(1)}x): verify organic maker count before sizing up.`);
  }
  if (totalTx > 400 && buySellBalance > 0.96 && volToLiqRatio > 12) {
    washScore += 20;
    flags.push('Suspiciously symmetric buy/sell bot cadence detected.');
  }
  if (asset.marketSession === 'WEEKEND_DEPEG' && absSpreadPct >= 1.0) {
    flags.push('Weekend TradFi Close: NYSE/Nasdaq closed — verify depth before chasing weekend depeg.');
  }
  if (userSim.priceImpactPct > 2.5) {
    flags.push(`Order size ($${userTradeUsd.toLocaleString()}) causes ${userSim.priceImpactPct.toFixed(2)}% AMM impact — split into tranches!`);
  }

  washScore = Math.min(100, washScore);
  const washTradeRisk: ParityEvaluation['washTradeRisk'] =
    washScore >= 60 ? 'HIGH' : washScore >= 32 ? 'ELEVATED' : 'LOW';

  // Anti-MEV Safe Max Slippage Ceiling (in bps): impact + 45 bps buffer, capped strictly at 250 bps (2.5%)
  const rawSlippageBps = Math.round(userSim.priceImpactPct * 100 + 45);
  const safeMaxSlippageBps = Math.max(30, Math.min(250, rawSlippageBps));

  // Recommend splitting if userTrade exceeds 1.5% price impact
  const recommendedTranches =
    userSim.priceImpactPct <= 1.0 ? 1 : Math.min(6, Math.ceil(userSim.priceImpactPct / 0.85));

  let verdict: ParityEvaluation['verdict'] = 'AT_PARITY';
  if (asset.isImposterDemo) {
    verdict = 'IMPOSTER_BLOCKED';
  } else if (direction === 'AT_PARITY') {
    verdict = 'AT_PARITY';
  } else if (optSim.netProfitUsd >= 8 && asset.liquidityUsd >= 25000 && washTradeRisk !== 'HIGH') {
    verdict = 'VERIFIED_EDGE';
  } else {
    verdict = 'FAKE_ARB_TRAP';
  }

  let trustScore = 96;
  if (asset.isImposterDemo) trustScore = 4;
  else {
    if (asset.liquidityUsd < 25000) trustScore -= 38;
    else if (asset.liquidityUsd < 100000) trustScore -= 14;
    if (washTradeRisk === 'HIGH') trustScore -= 32;
    else if (washTradeRisk === 'ELEVATED') trustScore -= 12;
    if (absSpreadPct > 8) trustScore -= 18;
    trustScore = Math.max(5, Math.min(99, trustScore));
  }

  return {
    spreadPct: Number(spreadPct.toFixed(2)),
    absSpreadPct: Number(absSpreadPct.toFixed(2)),
    direction,
    optimalTradeUsd: Math.round(optimalTradeUsd),
    maxNetProfitUsd: Number(Math.max(0, optSim.netProfitUsd).toFixed(2)),
    breakEvenTradeUsd: Math.round(breakEvenTradeUsd),
    userTradeUsd,
    userPriceImpactPct: Number(userSim.priceImpactPct.toFixed(2)),
    userNetProfitUsd: Number(userSim.netProfitUsd.toFixed(2)),
    safeMaxSlippageBps,
    recommendedTranches,
    verdict,
    washTradeRisk,
    washScore,
    volToLiqRatio: Number(volToLiqRatio.toFixed(2)),
    buySellBalance: Number(buySellBalance.toFixed(2)),
    trustScore,
    flags,
    curvePoints
  };
}

/**
 * Checks any Solana mint address against the CoinGecko Verified Asset Registry to catch imposter xStocks/clones.
 */
export function auditMintAgainstRegistry(
  mintInput: string,
  registry: VerifiedAssetEntry[],
  claimedSymbol?: string
): ImposterAuditResult {
  const clean = mintInput.trim();
  const exact = registry.find((a) => !a.isImposterDemo && a.officialMint.toLowerCase() === clean.toLowerCase());
  if (exact) {
    return {
      mintAddress: clean,
      status: 'COINGECKO_VERIFIED',
      matchedAsset: exact,
      headline: `COINGECKO VERIFIED MINT — ${exact.symbol} (${exact.name})`,
      detail: `Matches official CoinGecko Solana contract (${exact.coingeckoId}) on ${exact.dexName} with $${Math.round(exact.liquidityUsd).toLocaleString()} verified liquidity.`,
      safeToSwap: true
    };
  }

  const demoImposter = registry.find((a) => a.isImposterDemo && a.officialMint.toLowerCase() === clean.toLowerCase());
  if (demoImposter) {
    const legit = registry.find((a) => !a.isImposterDemo && a.symbol.toLowerCase() === demoImposter.symbol.toLowerCase());
    return {
      mintAddress: clean,
      status: 'IMPOSTER_CLONE',
      matchedAsset: legit,
      headline: `IMPOSTER CLONE BLOCKED — Fake ${demoImposter.symbol}!`,
      detail: `Contract ${clean.slice(0, 8)}...${clean.slice(-6)} mimics ${demoImposter.symbol} with thin/wash-traded liquidity ($${Math.round(demoImposter.liquidityUsd).toLocaleString()}). Official CoinGecko mint is ${legit?.officialMint ?? 'listed on CoinGecko'}.`,
      safeToSwap: false
    };
  }

  if (claimedSymbol) {
    const legitBySymbol = registry.find(
      (a) => !a.isImposterDemo && a.symbol.toLowerCase() === claimedSymbol.trim().toLowerCase()
    );
    if (legitBySymbol) {
      return {
        mintAddress: clean,
        status: 'IMPOSTER_CLONE',
        matchedAsset: legitBySymbol,
        headline: `IMPOSTER ALERT — Mismatched Mint for ${legitBySymbol.symbol}`,
        detail: `This mint does NOT match the official CoinGecko mint (${legitBySymbol.officialMint}) for ${legitBySymbol.symbol}. Do not swap without verifying issuer registry.`,
        safeToSwap: false
      };
    }
  }

  return {
    mintAddress: clean,
    status: 'UNVERIFIED_LONGTAIL',
    headline: 'UNVERIFIED LONG-TAIL SPL MINT',
    detail: 'Not in the curated verified registry. Check CoinGecko Onchain API pool depth and lock Safe Max Slippage <= 150 bps before executing.',
    safeToSwap: true
  };
}

/**
 * Generates a viral shareable Truth Receipt stamped with mandatory "Data by CoinGecko API" attribution.
 */
export function buildShareableTruthReceipt(asset: VerifiedAssetEntry, ev: ParityEvaluation): string {
  const badge =
    ev.verdict === 'IMPOSTER_BLOCKED'
      ? '🚨 IMPOSTER CLONE BLOCKED'
      : ev.verdict === 'VERIFIED_EDGE'
        ? '✅ VERIFIED CROSS-VENUE EDGE'
        : ev.verdict === 'FAKE_ARB_TRAP'
          ? '⚠️ FAKE ARB TRAP (NEGATIVE NET)'
          : '🟢 AT GLOBAL PARITY';

  return [
    `🛡️ VERITAIL TRUTH RECEIPT — ${asset.symbol} (${asset.name})`,
    `Verdict: ${badge} | Trust Score: ${ev.trustScore}/100`,
    `Mint: ${asset.officialMint}`,
    `DEX (${asset.dexName}): $${asset.dexPriceUsd.toFixed(asset.dexPriceUsd < 1 ? 6 : 2)} vs CoinGecko Ref: $${asset.refPriceUsd.toFixed(asset.refPriceUsd < 1 ? 6 : 2)} (${ev.spreadPct >= 0 ? '+' : ''}${ev.spreadPct}%)`,
    `Optimal Trade Size (Q*): $${ev.optimalTradeUsd.toLocaleString()} | Max Net Edge: $${ev.maxNetProfitUsd.toFixed(2)}`,
    `MEV Shield Safe Max Slippage: ${ev.safeMaxSlippageBps} bps (${(ev.safeMaxSlippageBps / 100).toFixed(2)}%) | Split Tranches: ${ev.recommendedTranches}x`,
    `Pool Liquidity: $${Math.round(asset.liquidityUsd).toLocaleString()} | Wash Risk: ${ev.washTradeRisk} (${ev.volToLiqRatio}x Vol/Liq)`,
    `Verified on VeriTail (Solana) • Data by CoinGecko API`
  ].join('\n');
}
