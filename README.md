# VERITAIL — CoinGecko-Verified Solana xStocks & Long-Tail Parity Terminal

> Built for **The "Long Tail" Hackathon (Superteam Earn × CoinGecko API on Solana — Dec 2026)**
> **Track:** Trading & Financial Markets
> **Attribution:** **Data by CoinGecko API** (zero API keys committed; live public CoinGecko + GeckoTerminal Solana endpoints + optional BYO CoinGecko Analyst API key in browser `localStorage`).

**VeriTail** solves four real pain points reported across `r/solana` and CoinGecko research:
1. **Imposter / Clone Tokenized Stocks (`xStocks`) Scams:** Compares any Solana mint address against the CoinGecko Verified Registry to stamp `COINGECKO VERIFIED` vs `IMPOSTER CLONE BLOCKED` and automatically locks unsafe swap routes.
2. **Closed-Form Optimal Trade Size ($Q^*$) & Weekend Depeg Shield:** Combines **CoinGecko Global/CEX Reference Prices** with **Solana On-Chain DEX Pool Reserves** (`Raydium`, `Orca`, `Meteora`) to plot an interactive 60fps AMM ($x \cdot y = k$) Net-Profit Curve — distinguishing **Verified Cross-Venue Edge** from **Fake-Arb Traps** where slippage destroys profit.
3. **MEV Sandwich Safe-Slippage Ceiling (bps) & Split Tranches:** Calculates strict slippage bounds (capped `<= 250 bps`) and split-tranche execution linked directly to **Jupiter (`jup.ag`)**.
4. **Solana Wallet Imposter & Sell-Into-Premium Scanner:** Connects **Phantom / Solflare** or scans any Solana address via Mainnet RPC (`getBalance` + `getTokenAccountsByOwner`) to detect fake tokens and highlight holdings trading at a DEX premium vs CoinGecko global reference.

## Quick Start
```bash
npm install
npm run test:unit   # Runs 4 deterministic AMM Q*, Fake-Arb Trap, Imposter Shield, and Jupiter tests
npm run dev         # Starts local Vite dev server
npm run build       # Strict TypeScript check + production build
```
