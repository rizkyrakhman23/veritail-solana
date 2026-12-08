import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_SOLANA_ASSETS } from '../src/engine/coingeckoClient.ts';
import {
  auditMintAgainstRegistry,
  buildShareableTruthReceipt,
  computeClosedFormOptimalSizeUsd,
  evaluateAssetParity,
  simulateAmmTrade
} from '../src/engine/parityEngine.ts';
import { buildJupiterSafeSwapUrl } from '../src/engine/solanaClient.ts';

test('Closed-form optimal trade size Q* maximizes net arbitrage profit on constant-product AMM', () => {
  const nvdax = CURATED_SOLANA_ASSETS.find((a) => a.id === 'nvdax-official')!;
  const qStar = computeClosedFormOptimalSizeUsd({
    dexPriceUsd: nvdax.dexPriceUsd,
    refPriceUsd: nvdax.refPriceUsd,
    liquidityUsd: nvdax.liquidityUsd,
    poolFeeRate: nvdax.poolFeeRate,
    direction: 'DISCOUNT_BUY_DEX'
  });

  assert.ok(qStar > 2000, `Expected substantial positive Q* on deep NVDAx pool, got ${qStar}`);

  const atOpt = simulateAmmTrade({
    tradeUsd: qStar,
    dexPriceUsd: nvdax.dexPriceUsd,
    refPriceUsd: nvdax.refPriceUsd,
    liquidityUsd: nvdax.liquidityUsd,
    poolFeeRate: nvdax.poolFeeRate,
    direction: 'DISCOUNT_BUY_DEX'
  });
  const halfOpt = simulateAmmTrade({
    tradeUsd: qStar * 0.5,
    dexPriceUsd: nvdax.dexPriceUsd,
    refPriceUsd: nvdax.refPriceUsd,
    liquidityUsd: nvdax.liquidityUsd,
    poolFeeRate: nvdax.poolFeeRate,
    direction: 'DISCOUNT_BUY_DEX'
  });
  const doubleOpt = simulateAmmTrade({
    tradeUsd: qStar * 2.0,
    dexPriceUsd: nvdax.dexPriceUsd,
    refPriceUsd: nvdax.refPriceUsd,
    liquidityUsd: nvdax.liquidityUsd,
    poolFeeRate: nvdax.poolFeeRate,
    direction: 'DISCOUNT_BUY_DEX'
  });

  assert.ok(atOpt.netProfitUsd > halfOpt.netProfitUsd, 'Q* must beat half-size profit');
  assert.ok(atOpt.netProfitUsd > doubleOpt.netProfitUsd, 'Q* must beat double-size profit');
});

test('Thin wash-traded long-tail pool is flagged as FAKE_ARB_TRAP with HIGH wash risk', () => {
  const trap = CURATED_SOLANA_ASSETS.find((a) => a.id === 'thin-longtail-trap')!;
  const ev = evaluateAssetParity(trap, 5000);

  assert.equal(ev.verdict, 'FAKE_ARB_TRAP');
  assert.equal(ev.washTradeRisk, 'HIGH');
  assert.ok(ev.userNetProfitUsd < 0, 'Large trade in thin pool should yield negative net profit');
  assert.ok(ev.safeMaxSlippageBps <= 250, 'MEV shield caps safe max slippage <= 250 bps');
});

test('Anti-Imposter Mint Verifier detects fake NVDAx clone and verifies official NVDAx mint', () => {
  const realNvda = CURATED_SOLANA_ASSETS.find((a) => a.id === 'nvdax-official')!;
  const fakeNvda = CURATED_SOLANA_ASSETS.find((a) => a.id === 'nvdax-imposter-demo')!;

  const realAudit = auditMintAgainstRegistry(realNvda.officialMint, CURATED_SOLANA_ASSETS);
  assert.equal(realAudit.status, 'COINGECKO_VERIFIED');
  assert.equal(realAudit.safeToSwap, true);

  const fakeAudit = auditMintAgainstRegistry(fakeNvda.officialMint, CURATED_SOLANA_ASSETS);
  assert.equal(fakeAudit.status, 'IMPOSTER_CLONE');
  assert.equal(fakeAudit.safeToSwap, false);

  const spoofedAudit = auditMintAgainstRegistry('RandomScamMint1234567890', CURATED_SOLANA_ASSETS, 'TSLAx');
  assert.equal(spoofedAudit.status, 'IMPOSTER_CLONE');
  assert.equal(spoofedAudit.safeToSwap, false);
});

test('Shareable Truth Receipt includes mandatory Data by CoinGecko API attribution and Jupiter URL builds cleanly', () => {
  const tsla = CURATED_SOLANA_ASSETS.find((a) => a.id === 'tslax-official')!;
  const ev = evaluateAssetParity(tsla, 4000);
  assert.equal(ev.direction, 'PREMIUM_SELL_DEX');
  assert.equal(ev.verdict, 'VERIFIED_EDGE');

  const receipt = buildShareableTruthReceipt(tsla, ev);
  assert.ok(receipt.includes('Data by CoinGecko API'));
  assert.ok(receipt.includes(tsla.officialMint));

  const jupUrl = buildJupiterSafeSwapUrl(tsla, ev.direction);
  assert.ok(jupUrl.startsWith(`https://jup.ag/swap/${tsla.officialMint}-`));
});
