# VERITAIL — CoinGecko-Verified Solana xStocks & Long-Tail Parity Terminal

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-14F195?style=for-the-badge)](https://rizkyrakhman23.github.io/veritail-solana/)
[![Data by CoinGecko API](https://img.shields.io/badge/Data_by-CoinGecko_API-8DC63F?style=for-the-badge)](https://www.coingecko.com/en/api)
[![Solana Mainnet](https://img.shields.io/badge/Solana-Mainnet_RPC_+_Jupiter-9945FF?style=for-the-badge)](https://solana.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)

> **Built for The "Long Tail" Hackathon (Superteam Earn × CoinGecko API on Solana)**
> **Track:** Trading & Financial Markets
> **Live App:** https://rizkyrakhman23.github.io/veritail-solana/
> **Attribution:** **Data by CoinGecko API** (100% client-side, zero leaked API keys in git; queries live public CoinGecko + GeckoTerminal Solana endpoints out-of-the-box, with optional BYO CoinGecko Analyst API key stored solely in browser `localStorage`).

---

## Why VeriTail? (Real Problems Verified Across Solana & CoinGecko Users)

Retail traders and DeFi desks trading Solana **tokenized stocks (`xStocks`: `NVDAx`, `TSLAx`, `AAPLx`, `SPYx`)** and **long-tail Solana DEX pairs** face four recurring losses:

1. **Imposter / Clone `xStocks` Mint Scams:** Malicious deployers launch lookalike tickers (`NVDAx`, `TSLAx`) with fake SPL mint addresses.
   - **VeriTail Fix:** **Anti-Imposter Mint Shield** audits any Solana mint against the CoinGecko Verified Registry, stamping `COINGECKO VERIFIED` vs `IMPOSTER CLONE BLOCKED` and automatically locking unsafe Jupiter execution links.
2. **Weekend Depeg Illusion vs. Fake-Arb Traps:** A pool showing a `+4%` or `+12%` spread against global spot often hides thin liquidity (`>53%` dead/wash-traded long-tail pools) where AMM price impact turns a seemingly profitable trade into a net loss.
   - **VeriTail Fix:** **Closed-Form Optimal Trade Size ($Q^*$) Engine** merges **CoinGecko Global/CEX Reference Prices** with **Solana On-Chain Pool Reserves** (`Raydium`, `Orca`, `Meteora`) to compute exact constant-product ($x \cdot y = k$) optimal trade size $Q^*$, plot a **60fps interactive Net-Profit vs. Trade-Size Canvas**, and distinguish **Verified Cross-Venue Edge** from **Fake-Arb Traps**.
3. **MEV Sandwich Attacks from Loose Slippage:** Setting lazy 3%–5% slippage invites Jito/MEV sandwich extraction on Solana DEXs.
   - **VeriTail Fix:** **Anti-MEV Safe-Slippage Ceiling (bps)** computes strict price-impact-bounded slippage (capped `<= 250 bps`), recommends **Split Tranches** when order size exceeds safe single-block depth, and generates a pre-configured **Jupiter (`jup.ag`) Safe Swap Route** (automatically disabled on Scam Clones & Fake-Arb Traps).
4. **Silent Wallet Risk & Missed Sell-Into-Premium Windows:** Holders rarely notice when a long-tail or `xStock` token in their wallet trades at an on-chain premium or turns out to be an unverified clone.
   - **VeriTail Fix:** **Solana Wallet Guard** connects **Phantom / Solflare** directly or scans any Solana address via **Solana Mainnet RPC** (`getBalance` + `getTokenAccountsByOwner`), highlighting imposter holdings and **Sell-Into-Premium** alerts — plus a one-click shareable **CoinGecko Truth Receipt** stamped `Data by CoinGecko API`.

---

## CoinGecko API Integration & Attribution Architecture

| Layer | Endpoint / Source | Purpose in VeriTail |
| :--- | :--- | :--- |
| **Global Market Reference** | `api.coingecko.com/api/v3/simple/price` (or `pro-api.coingecko.com` with BYO Analyst key) | Real-time global spot USD prices for `SOL`, `JUP`, `RAY`, `BONK`, `WIF`, `PYTH`, `JTO` & reference anchoring |
| **Solana On-Chain DEX Pools** | `api.geckoterminal.com/api/v2/networks/solana/trending_pools` (CoinGecko Onchain DEX API) | Live Solana pool reserves (`reserve_in_usd`), 24h DEX volume, base token price, and wash-trading turnover ratio (`volume / liquidity`) |
| **Attribution & Brand Integrity** | Header badge, asset rail, 60fps Canvas watermark, and Shareable Truth Receipt | Persistent **`Data by CoinGecko API`** branding designed to drive organic trust and viral social sharing back to CoinGecko |
| **Key Security** | Optional BYO Analyst API key modal (`localStorage` only) | **Zero secrets in repository** — works immediately out-of-the-box with public endpoints and upgrades seamlessly with a CoinGecko Analyst key |

---

## Architecture

```text
src/
├── engine/
│   ├── parityEngine.ts      # Constant-product AMM simulator, closed-form Q*, wash-risk, MEV cap, Mint Shield, Truth Receipt
│   ├── coingeckoClient.ts   # Live CoinGecko + GeckoTerminal Solana fetcher + official xStocks registry
│   └── solanaClient.ts      # Phantom/Solflare wallet connect, Solana Mainnet RPC scanner, Jupiter safe-swap URL builder
├── components/
│   └── ParityCurveCanvas.tsx # 60fps interactive click-to-size HTML5 Canvas (Q* peak vs red slippage cliff)
└── App.tsx                  # 3-column institutional dark terminal + BYO CoinGecko Analyst key modal
test/
└── parityEngine.test.ts     # Deterministic unit tests verifying Q* optimality, Fake-Arb Trap detection, Imposter Shield & Jupiter guard
```

---

## Quick Start & Verification

```bash
npm install
npm run test:unit   # Runs 4 deterministic unit tests (Q* optimality, Fake-Arb Trap, Imposter Shield, Truth Receipt & Jupiter URL)
npm run dev         # Starts local Vite dev server
npm run build       # Strict TypeScript compilation + production Vite bundle
```

---

## License

MIT License — see [LICENSE](LICENSE) for details.
