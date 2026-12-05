import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { toDataSuffix, fromDataSuffix } from "@celo/attribution-tags";
import type { Client, Wallet } from "@altananetwork/sdk";
import {
  custom,
  decodeFunctionData,
  encodeAbiParameters,
  encodeEventTopics,
  encodeFunctionResult,
  parseEther,
  parseTransaction,
  type Hex,
  type TransactionReceipt,
} from "viem";
import { generatePrivateKey } from "viem/accounts";
import {
  AGENT_URI,
  AGENT_WALLET_ADDRESS,
  ATTRIBUTION_TAG,
  CELO_CHAIN_ID,
  CELO_USDT_ADDRESS,
  ERC8004_IDENTITY_REGISTRY,
  ERC8004_REPUTATION_REGISTRY,
  TEXTILE_FX_BASE_URL,
} from "../src/config.js";
import {
  createAttributedWalletClient,
  createCeloPublicClient,
  verifyTaggedTx,
} from "../src/celo-client.js";
import {
  ERC8004_ABI,
  extractAgentIdFromReceipt,
  readAgentBalance,
  readAgentIdentity,
  readRegistryMetadata,
} from "../src/erc8004.js";
import {
  evaluateCorridorPolicy,
  fetchCeloCorridors,
  tokenSymbol,
} from "../src/textile-fx.js";
import { buildX402Requirement, validateX402Requirement } from "../src/x402.js";
import {
  buildDefaultContractorPermissions,
  createAltanaCeloClient,
  quoteAndGrantAltanaSession,
} from "../src/altana-vault.js";

test("ERC-8021 attribution suffix encodes and decodes celo_958b87119970", () => {
  const suffix = toDataSuffix(ATTRIBUTION_TAG);
  const decoded = fromDataSuffix(suffix);
  assert.ok(decoded, "Suffix must decode");
  assert.ok(decoded.codes.includes(ATTRIBUTION_TAG), "Decoded codes must include attribution tag");
  assert.equal(decoded.schemaId, 0);
});

test("Attributed wallet client appends ERC-8021 suffix and verifyTaggedTx validates offline", async () => {
  const testKey = generatePrivateKey();
  const capturedRawTxs: Hex[] = [];
  const taggedHash =
    "0x79d6e210e6e0a6b41d6aea8a2f4e9673cc9885f2f3bb5f7c3daaa0d8b3043381" as Hex;
  const untaggedHash =
    "0x1111111111111111111111111111111111111111111111111111111111111111" as Hex;

  const mockTransport = custom({
    async request({ method, params }) {
      switch (method) {
        case "eth_chainId":
          return `0x${CELO_CHAIN_ID.toString(16)}`;
        case "eth_getTransactionCount":
          return "0x7";
        case "eth_estimateGas":
          return "0x7530";
        case "eth_maxPriorityFeePerGas":
          return "0x3b9aca00";
        case "eth_gasPrice":
          return "0x12a05f200";
        case "eth_getBlockByNumber":
          return {
            number: "0x5000000",
            baseFeePerGas: "0x12a05f200",
            timestamp: "0x67500000",
            transactions: [],
          };
        case "eth_sendRawTransaction": {
          const [rawTx] = params as [Hex];
          capturedRawTxs.push(rawTx);
          return taggedHash;
        }
        case "eth_getTransactionByHash": {
          const [hash] = params as [Hex];
          if (hash === taggedHash) {
            return {
              hash: taggedHash,
              from: AGENT_WALLET_ADDRESS,
              to: AGENT_WALLET_ADDRESS,
              input: toDataSuffix(ATTRIBUTION_TAG),
              value: "0x38d7ea4c68000",
              nonce: "0x7",
              gas: "0x7530",
              gasPrice: "0x12a05f200",
              blockHash:
                "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
              blockNumber: "0x5000001",
              transactionIndex: "0x0",
              type: "0x2",
            };
          }
          return {
            hash: untaggedHash,
            from: AGENT_WALLET_ADDRESS,
            to: AGENT_WALLET_ADDRESS,
            input: "0x",
            value: "0x0",
            nonce: "0x8",
            gas: "0x5208",
            gasPrice: "0x12a05f200",
            blockHash:
              "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
            blockNumber: "0x5000002",
            transactionIndex: "0x0",
            type: "0x2",
          };
        }
        default:
          throw new Error(`Unexpected RPC method in offline test: ${method}`);
      }
    },
  }, { retryCount: 0 });

  const walletClient = createAttributedWalletClient(testKey, mockTransport);
  const hash = await walletClient.sendTransaction({
    to: AGENT_WALLET_ADDRESS,
    value: parseEther("0.001"),
  });

  assert.equal(hash, taggedHash);
  assert.equal(capturedRawTxs.length, 1);

  const parsed = parseTransaction(capturedRawTxs[0]);
  assert.equal(parsed.chainId, CELO_CHAIN_ID);
  assert.ok(parsed.data, "Signed transaction must include ERC-8021 calldata suffix");
  const decoded = fromDataSuffix(parsed.data);
  assert.ok(decoded?.codes.includes(ATTRIBUTION_TAG));

  const publicClient = createCeloPublicClient(mockTransport);
  const taggedCheck = await verifyTaggedTx(publicClient, taggedHash);
  assert.equal(taggedCheck.tagged, true);
  assert.ok(taggedCheck.codes.includes(ATTRIBUTION_TAG));

  const untaggedCheck = await verifyTaggedTx(publicClient, untaggedHash);
  assert.equal(untaggedCheck.tagged, false);
  assert.deepEqual(untaggedCheck.codes, []);
});

test("ERC-8004 Identity Registry reads metadata, balance, and agent identity via mocked Celo RPC", async () => {
  const mockTransport = custom({
    async request({ method, params }) {
      assert.equal(method, "eth_call");
      const [call] = params as [{ to: string; data: Hex }];
      assert.equal(call.to.toLowerCase(), ERC8004_IDENTITY_REGISTRY.toLowerCase());

      const decoded = decodeFunctionData({ abi: ERC8004_ABI, data: call.data });
      switch (decoded.functionName) {
        case "name":
          return encodeFunctionResult({
            abi: ERC8004_ABI,
            functionName: "name",
            result: "AgentIdentity",
          });
        case "symbol":
          return encodeFunctionResult({
            abi: ERC8004_ABI,
            functionName: "symbol",
            result: "AGENT",
          });
        case "balanceOf":
          assert.equal(
            decoded.args[0].toLowerCase(),
            AGENT_WALLET_ADDRESS.toLowerCase()
          );
          return encodeFunctionResult({
            abi: ERC8004_ABI,
            functionName: "balanceOf",
            result: 1n,
          });
        case "ownerOf":
          assert.equal(decoded.args[0], 10157n);
          return encodeFunctionResult({
            abi: ERC8004_ABI,
            functionName: "ownerOf",
            result: AGENT_WALLET_ADDRESS,
          });
        case "tokenURI":
          assert.equal(decoded.args[0], 10157n);
          return encodeFunctionResult({
            abi: ERC8004_ABI,
            functionName: "tokenURI",
            result: AGENT_URI,
          });
        default:
          throw new Error(`Unexpected contract call: ${decoded.functionName}`);
      }
    },
  }, { retryCount: 0 });

  const client = createCeloPublicClient(mockTransport);
  const meta = await readRegistryMetadata(client);
  assert.equal(meta.registry, ERC8004_IDENTITY_REGISTRY);
  assert.equal(meta.name, "AgentIdentity");
  assert.equal(meta.symbol, "AGENT");

  const balance = await readAgentBalance(client, AGENT_WALLET_ADDRESS);
  assert.equal(balance, 1n);

  const identity = await readAgentIdentity(client, 10157n);
  assert.deepEqual(identity, {
    agentId: "10157",
    owner: AGENT_WALLET_ADDRESS,
    agentURI: AGENT_URI,
  });
});

test("ERC-8004 extractAgentIdFromReceipt parses Registered and mint Transfer logs offline", () => {
  const registeredTopics = encodeEventTopics({
    abi: ERC8004_ABI,
    eventName: "Registered",
    args: { agentId: 10157n, owner: AGENT_WALLET_ADDRESS },
  });
  const registeredData = encodeAbiParameters(
    [{ type: "string", name: "agentURI" }],
    [AGENT_URI]
  );

  const registeredReceipt = {
    logs: [
      {
        address: ERC8004_IDENTITY_REGISTRY,
        topics: registeredTopics,
        data: registeredData,
      },
    ],
  } as unknown as TransactionReceipt;
  assert.equal(extractAgentIdFromReceipt(registeredReceipt), 10157n);

  const mintTopics = encodeEventTopics({
    abi: ERC8004_ABI,
    eventName: "Transfer",
    args: {
      from: "0x0000000000000000000000000000000000000000",
      to: AGENT_WALLET_ADDRESS,
      tokenId: 10157n,
    },
  });
  const mintReceipt = {
    logs: [
      {
        address: ERC8004_IDENTITY_REGISTRY,
        topics: mintTopics,
        data: "0x",
      },
    ],
  } as unknown as TransactionReceipt;
  assert.equal(extractAgentIdFromReceipt(mintReceipt), 10157n);

  const secondaryTransferTopics = encodeEventTopics({
    abi: ERC8004_ABI,
    eventName: "Transfer",
    args: {
      from: AGENT_WALLET_ADDRESS,
      to: CELO_USDT_ADDRESS,
      tokenId: 10157n,
    },
  });
  const ignoredReceipt = {
    logs: [
      {
        address: CELO_USDT_ADDRESS,
        topics: registeredTopics,
        data: registeredData,
      },
      {
        address: ERC8004_IDENTITY_REGISTRY,
        topics: secondaryTransferTopics,
        data: "0x",
      },
    ],
  } as unknown as TransactionReceipt;
  assert.equal(extractAgentIdFromReceipt(ignoredReceipt), null);
});

test("Textile FX v2 corridor fetcher parses Celo Mainnet 42220 levels offline and handles HTTP errors", async () => {
  const seenUrls: string[] = [];
  const fixture = {
    data: {
      chainId: CELO_CHAIN_ID,
      asOf: "2026-12-05T12:00:00.000Z",
      pairs: [
        {
          sellToken: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
          buyToken: "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f",
          sellDecimals: 6,
          buyDecimals: 6,
          minSellAmount: "1000000",
          maxSellAmount: "250000000",
          levels: [{ sellAmount: "10000000", buyAmount: "15250000000" }],
        },
        {
          sellToken: "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e",
          buyToken: "0x0dc4f92879b7670e5f4e4e6e3c801d229129d90d",
          sellDecimals: 6,
          buyDecimals: 18,
          minSellAmount: "5000000",
          maxSellAmount: "1000000000",
          levels: [{ sellAmount: "1000000", buyAmount: "16200000000000000000000" }],
        },
      ],
    },
  };

  const mockFetch: typeof fetch = async (input, init) => {
    seenUrls.push(String(input));
    const headers = init?.headers as Record<string, string> | undefined;
    assert.equal(headers?.Accept, "application/json");
    return new Response(JSON.stringify(fixture), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const data = await fetchCeloCorridors(mockFetch);
  assert.deepEqual(seenUrls, [
    `${TEXTILE_FX_BASE_URL}/rfq/levels?chainId=${CELO_CHAIN_ID}`,
  ]);
  assert.equal(data.chainId, CELO_CHAIN_ID);
  assert.equal(data.asOf, fixture.data.asOf);
  assert.equal(data.pairs.length, 2);
  assert.equal(data.formatted[0].pair, "USDT/cNGN");
  assert.equal(data.formatted[0].minSellHuman, "1.0000");
  assert.equal(data.formatted[0].maxSellHuman, "250.0000");
  assert.equal(data.formatted[0].indicativeRate, "1525.000000");
  assert.equal(data.formatted[1].pair, "USDT/IDRX");
  assert.equal(data.formatted[1].indicativeRate, "16200.000000");
  assert.equal(tokenSymbol("0x1234567890abcdef1234567890abcdef12345678"), "0x1234...5678");

  const failingFetch: typeof fetch = async () =>
    new Response("upstream unavailable", { status: 503 });
  await assert.rejects(
    () => fetchCeloCorridors(failingFetch),
    /Textile FX levels failed: HTTP 503/
  );
});

test("Policy guardrails approve compliant contractor payout and block policy violations", () => {
  const ok = evaluateCorridorPolicy({
    sellToken: CELO_USDT_ADDRESS,
    buyToken: "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f",
    notionalUsd: 120,
    slippageBps: 30,
  });
  assert.equal(ok.allowed, true);
  assert.deepEqual(ok.reasons, []);

  const blocked = evaluateCorridorPolicy({
    sellToken: "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e",
    buyToken: "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f",
    notionalUsd: 900,
    slippageBps: 150,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reasons.length, 2);

  const unallowlisted = evaluateCorridorPolicy({
    sellToken: "0x000000000000000000000000000000000000dead",
    buyToken: "0x000000000000000000000000000000000000beef",
    notionalUsd: 0,
    slippageBps: 10,
  });
  assert.equal(unallowlisted.allowed, false);
  assert.equal(unallowlisted.reasons.length, 3);
});

test("x402 requirement targets Celo Mainnet eip155:42220 and rejects invalid payloads", () => {
  const req = buildX402Requirement({
    resource: "https://devbox-zero-ops.github.io/celo-corridor-agent/corridor-quote",
    description: "Contractor payout quote",
    amountAtomicUsdt: "1000000",
  });
  assert.equal(req.network, `eip155:${CELO_CHAIN_ID}`);
  assert.equal(req.payTo, AGENT_WALLET_ADDRESS);
  const check = validateX402Requirement(req);
  assert.equal(check.valid, true);
  assert.deepEqual(check.reasons, []);

  const badCheck = validateX402Requirement({
    ...req,
    network: "eip155:1",
    payTo: "0x1234" as `0x${string}`,
    maxAmountRequired: "0",
    extra: { ...req.extra, attributionTag: "wrong_tag" },
  });
  assert.equal(badCheck.valid, false);
  assert.equal(badCheck.reasons.length, 4);
});

test("Altana vault builds Celo client, scoped contractor permissions, and session grant offline", async () => {
  const sdkClient = createAltanaCeloClient();
  assert.equal(typeof sdkClient.createWallet, "function");
  assert.equal(typeof sdkClient.grantSession, "function");

  const defaultPerms = buildDefaultContractorPermissions({
    allowTarget: ERC8004_IDENTITY_REGISTRY,
  });
  assert.deepEqual(defaultPerms.calls, [{ to: ERC8004_IDENTITY_REGISTRY }]);
  assert.deepEqual(defaultPerms.spend, [
    {
      token: CELO_USDT_ADDRESS,
      limit: 250_000_000n,
      period: "day",
    },
  ]);

  const customPerms = buildDefaultContractorPermissions({
    allowTarget: ERC8004_IDENTITY_REGISTRY,
    dailyUsdtLimit: 100_000_000n,
  });
  assert.equal(customPerms.spend?.[0]?.limit, 100_000_000n);

  const calls: string[] = [];
  const mockClient = {
    async quoteGrantSession(args: { chainId: number; expiry: number }) {
      calls.push(`quote:${args.chainId}`);
      return { totalFeeWei: 18_012_117_000_000_000_000n, expiry: args.expiry };
    },
    async grantSession(args: { chainId: number; expiry: number }) {
      calls.push(`grant:${args.chainId}`);
      return { status: "confirmed", legs: [{ chainId: args.chainId }] };
    },
  } as unknown as Client;
  const mockWallet = { address: AGENT_WALLET_ADDRESS } as unknown as Wallet;

  const before = Math.floor(Date.now() / 1000);
  const out = await quoteAndGrantAltanaSession({
    client: mockClient,
    wallet: mockWallet,
    adminPrivateKey: generatePrivateKey(),
    allowTarget: ERC8004_IDENTITY_REGISTRY,
    ttlSeconds: 3600,
  });

  assert.deepEqual(calls, [`quote:${CELO_CHAIN_ID}`, `grant:${CELO_CHAIN_ID}`]);
  assert.ok(out.expiry >= before + 3599 && out.expiry <= before + 3605);
  assert.equal((out.result as { status: string }).status, "confirmed");
});

test("Published agent registration manifest (docs/agent.json) matches Celo Mainnet config", () => {
  const agentJsonPath = fileURLToPath(new URL("../docs/agent.json", import.meta.url));
  const manifest = JSON.parse(readFileSync(agentJsonPath, "utf-8")) as {
    chainId: number;
    agentId: string;
    payTo: string;
    attributionTag: string;
    x402Support: boolean;
    supportedTrustRegistries: {
      identityRegistry: string;
      reputationRegistry: string;
    };
  };

  assert.equal(manifest.chainId, CELO_CHAIN_ID);
  assert.equal(manifest.agentId, "10157");
  assert.equal(manifest.payTo, AGENT_WALLET_ADDRESS);
  assert.equal(manifest.attributionTag, ATTRIBUTION_TAG);
  assert.equal(manifest.x402Support, true);
  assert.equal(manifest.supportedTrustRegistries.identityRegistry, ERC8004_IDENTITY_REGISTRY);
  assert.equal(manifest.supportedTrustRegistries.reputationRegistry, ERC8004_REPUTATION_REGISTRY);
});
