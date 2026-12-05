# CeloGuard Treasury Agent — Celo Mainnet · Agents Open for Business

Built for the **Agents Open for Business** hackathon on **Celo Mainnet (`Chain ID: 42220`)** (`https://www.loops.house/agents-open-for-business`).

- **Live Web App**: https://devbox-zero-ops.github.io/celo-corridor-agent/
- **Agent Registration (`agentURI`)**: https://devbox-zero-ops.github.io/celo-corridor-agent/agent.json
- **Named User & Real Job**: **DevBox Zero Ops Cross-Border Contractor Studio** — automates recurring USD₮ contractor payouts & x402 API/compute settlements across Celo local-currency stablecoin corridors (`cNGN`, `IDRX`, `wARS`, `wBRL`, `wMXN`, `wCOP`) under an **Altana Smart Agentic Wallet** with on-chain Keystore spend caps & contract allowlists.

## On-Chain Celo Mainnet Verification
- **Network**: Celo Mainnet (`42220`, RPC `https://forno.celo.org`)
- **ERC-8004 Identity Registry**: `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`
- **ERC-8004 Agent ID**: **`10157`**
- **ERC-8004 Registry TX (Attribution-Tagged)**: [`0x79d6e210e6e0a6b41d6aea8a2f4e9673cc9885f2f3bb5f7c3daaa0d8b3043381`](https://celoscan.io/tx/0x79d6e210e6e0a6b41d6aea8a2f4e9673cc9885f2f3bb5f7c3daaa0d8b3043381) (Block `83886657`)
- **ERC-8021 Attribution Tag**: `celo_958b87119970` (enforced via `@celo/attribution-tags` `withAttribution` in `src/celo-client.ts` & `appCode` in `src/altana-vault.ts`, verified with `verifyTx` on both TXs)
- **Tagged Treasury Heartbeat TX**: [`0xd2d2e7a04292e72442d50fde83b8a14253f31cf14c502ff365edc82d0d4e5c38`](https://celoscan.io/tx/0xd2d2e7a04292e72442d50fde83b8a14253f31cf14c502ff365edc82d0d4e5c38) (Block `83886790`)
- **Agent / x402 PayTo Wallet**: [`0xe4c8739bCC488bD98978CE976511735e0499d432`](https://celoscan.io/address/0xe4c8739bCC488bD98978CE976511735e0499d432)
- **Altana Smart Agentic Wallet (`@altananetwork/sdk@1.2.0`)**: Counterfactual wallet & Keystore session-key policy integrated (`src/altana-vault.ts`); mainnet Keystore registration quote verified (`~18.012117 CELO` relay/Keystore fee on `0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6`).

## Architecture
1. `src/celo-client.ts` — Central `viem` Celo Mainnet client extended with `@celo/attribution-tags` (`withAttribution("celo_958b87119970")`) and `verifyTx` receipt verification.
2. `src/erc8004.ts` — On-chain ERC-8004 Identity Registry (`0x8004A169...539a432`) registration & `Registered` / `Transfer` `agentId` log parser.
3. `src/altana-vault.ts` — Non-custodial `@altananetwork/sdk` Smart Agentic Wallet + Keystore scoped session key (`250 USD₮/day` spend cap, allowlisted target, 7-day expiry).
4. `src/textile-fx.ts` — Live Textile FX v2 RFQ levels (`https://api.textilecredit.com/v2/rfq/levels?chainId=42220`) + policy guardrail checks.
5. `src/x402.ts` — `eip155:42220` x402 payment requirement & verification builder for `0xe4c8739bCC488bD98978CE976511735e0499d432`.

## Quick Reproduce
```bash
npm install
npm run build
npm test              # 100% offline deterministic unit & integration suite (no network or secrets required)
npm run test:live     # Optional live Celo Mainnet RPC + Textile FX API smoke tests
npm run cli -- status
npm run cli -- corridors
npm run cli -- quote 45 25
```
