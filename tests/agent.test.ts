import assert from "node:assert/strict";
import test from "node:test";
import { toDataSuffix, fromDataSuffix } from "@celo/attribution-tags";
import { ATTRIBUTION_TAG, CELO_CHAIN_ID, ERC8004_IDENTITY_REGISTRY } from "../src/config.js";
import { createCeloPublicClient } from "../src/celo-client.js";
import { readRegistryMetadata } from "../src/erc8004.js";
import { evaluateCorridorPolicy, fetchCeloCorridors } from "../src/textile-fx.js";
import { buildX402Requirement, validateX402Requirement } from "../src/x402.js";

test("ERC-8021 attribution suffix encodes and decodes celo_958b87119970", () => {
  const suffix = toDataSuffix(ATTRIBUTION_TAG);
  const decoded = fromDataSuffix(suffix);
  assert.ok(decoded, "Suffix must decode");
  assert.ok(decoded.codes.includes(ATTRIBUTION_TAG), "Decoded codes must include attribution tag");
});

test("Policy guardrails approve compliant contractor payout and block over-cap", () => {
  const ok = evaluateCorridorPolicy({
    sellToken: "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e",
    buyToken: "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f",
    notionalUsd: 120,
    slippageBps: 30,
  });
  assert.equal(ok.allowed, true);

  const blocked = evaluateCorridorPolicy({
    sellToken: "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e",
    buyToken: "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f",
    notionalUsd: 900,
    slippageBps: 150,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reasons.length, 2);
});

test("x402 requirement targets Celo Mainnet eip155:42220 with valid PayTo", () => {
  const req = buildX402Requirement({
    resource: "https://devbox-zero-ops.github.io/celo-corridor-agent/corridor-quote",
    description: "Contractor payout quote",
    amountAtomicUsdt: "1000000",
  });
  assert.equal(req.network, `eip155:${CELO_CHAIN_ID}`);
  const check = validateX402Requirement(req);
  assert.equal(check.valid, true);
});

test("Celo Mainnet ERC-8004 Identity Registry responds on-chain", async () => {
  const client = createCeloPublicClient();
  const meta = await readRegistryMetadata(client);
  assert.equal(meta.registry, ERC8004_IDENTITY_REGISTRY);
  assert.equal(meta.name, "AgentIdentity");
  assert.equal(meta.symbol, "AGENT");
});

test("Textile FX v2 returns live Celo Mainnet 42220 corridor levels", async () => {
  const data = await fetchCeloCorridors();
  assert.equal(data.chainId, CELO_CHAIN_ID);
  assert.ok(data.pairs.length > 0, "Expected at least one live Celo corridor pair");
});
