import assert from "node:assert/strict";
import test from "node:test";
import { CELO_CHAIN_ID, ERC8004_IDENTITY_REGISTRY } from "../src/config.js";
import { createCeloPublicClient } from "../src/celo-client.js";
import { readRegistryMetadata } from "../src/erc8004.js";
import { fetchCeloCorridors } from "../src/textile-fx.js";

test("Live Celo Mainnet ERC-8004 Identity Registry responds on-chain", async () => {
  const client = createCeloPublicClient();
  const meta = await readRegistryMetadata(client);
  assert.equal(meta.registry, ERC8004_IDENTITY_REGISTRY);
  assert.equal(meta.name, "AgentIdentity");
  assert.equal(meta.symbol, "AGENT");
});

test("Live Textile FX v2 returns Celo Mainnet 42220 corridor levels", async () => {
  const data = await fetchCeloCorridors();
  assert.equal(data.chainId, CELO_CHAIN_ID);
  assert.ok(data.pairs.length > 0, "Expected at least one live Celo corridor pair");
});
