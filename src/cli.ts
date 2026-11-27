import { readFileSync } from "node:fs";
import { formatEther, parseEther, type Hex } from "viem";
import {
  AGENT_URI,
  AGENT_WALLET_ADDRESS,
  ATTRIBUTION_TAG,
  CELO_CHAIN_ID,
  ERC8004_IDENTITY_REGISTRY,
} from "./config.js";
import {
  createAttributedWalletClient,
  createCeloPublicClient,
  verifyTaggedTx,
} from "./celo-client.js";
import {
  ERC8004_ABI,
  extractAgentIdFromReceipt,
  readAgentBalance,
  readRegistryMetadata,
} from "./erc8004.js";
import {
  prepareAltanaSmartWallet,
  quoteAndGrantAltanaSession,
} from "./altana-vault.js";
import { evaluateCorridorPolicy, fetchCeloCorridors } from "./textile-fx.js";
import { buildX402Requirement, validateX402Requirement } from "./x402.js";

function loadPrivateKey(): Hex {
  if (process.env.AGENT_PRIVATE_KEY) {
    return process.env.AGENT_PRIVATE_KEY as Hex;
  }
  const path = process.env.WALLETS_JSON_PATH;
  if (!path) {
    throw new Error("Set AGENT_PRIVATE_KEY or WALLETS_JSON_PATH");
  }
  const raw = JSON.parse(readFileSync(path, "utf-8")) as {
    evm?: { private_key?: string };
  };
  const pk = raw?.evm?.private_key;
  if (!pk) throw new Error("Missing evm.private_key in WALLETS_JSON_PATH");
  return (pk.startsWith("0x") ? pk : `0x${pk}`) as Hex;
}

async function main() {
  const [cmd = "status", ...args] = process.argv.slice(2);
  const publicClient = createCeloPublicClient();

  if (cmd === "status") {
    const [bal, meta, regBal] = await Promise.all([
      publicClient.getBalance({ address: AGENT_WALLET_ADDRESS }),
      readRegistryMetadata(publicClient),
      readAgentBalance(publicClient, AGENT_WALLET_ADDRESS),
    ]);
    console.log(
      JSON.stringify(
        {
          chainId: CELO_CHAIN_ID,
          agentWallet: AGENT_WALLET_ADDRESS,
          celoBalance: formatEther(bal),
          attributionTag: ATTRIBUTION_TAG,
          erc8004: { ...meta, ownedAgents: regBal.toString() },
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === "corridors") {
    const data = await fetchCeloCorridors();
    console.log(JSON.stringify({ asOf: data.asOf, corridors: data.formatted.slice(0, 10) }, null, 2));
    return;
  }

  if (cmd === "quote") {
    const amountUsd = Number(args[0] ?? "45");
    const slippageBps = Number(args[1] ?? "25");
    const policy = evaluateCorridorPolicy({
      sellToken: "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e",
      buyToken: "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f",
      notionalUsd: amountUsd,
      slippageBps,
    });
    const x402 = buildX402Requirement({
      resource: "https://devbox-zero-ops.github.io/celo-corridor-agent/corridor-quote",
      description: `CeloGuard USD₮->cNGN contractor payout ($${amountUsd})`,
      amountAtomicUsdt: String(Math.round(amountUsd * 1e6)),
    });
    console.log(JSON.stringify({ policy, x402, x402Check: validateX402Requirement(x402) }, null, 2));
    return;
  }

  if (cmd === "verify-tx") {
    const hash = args[0] as Hex | undefined;
    if (!hash) throw new Error("Usage: verify-tx <0xHash>");
    const res = await verifyTaggedTx(publicClient, hash);
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (cmd === "register-8004") {
    const pk = loadPrivateKey();
    const walletClient = createAttributedWalletClient(pk);
    const hash = await walletClient.writeContract({
      address: ERC8004_IDENTITY_REGISTRY,
      abi: ERC8004_ABI,
      functionName: "register",
      args: [AGENT_URI],
    });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    const agentId = extractAgentIdFromReceipt(receipt);
    const attribution = await verifyTaggedTx(publicClient, hash);
    console.log(
      JSON.stringify(
        {
          status: receipt.status,
          txHash: hash,
          blockNumber: receipt.blockNumber.toString(),
          agentId: agentId?.toString() ?? null,
          attribution,
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === "tagged-ping") {
    const pk = loadPrivateKey();
    const walletClient = createAttributedWalletClient(pk);
    const hash = await walletClient.sendTransaction({
      to: AGENT_WALLET_ADDRESS,
      value: parseEther("0.001"),
    });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    const attribution = await verifyTaggedTx(publicClient, hash);
    const bal = await publicClient.getBalance({ address: AGENT_WALLET_ADDRESS });
    console.log(
      JSON.stringify(
        {
          status: receipt.status,
          txHash: hash,
          blockNumber: receipt.blockNumber.toString(),
          attribution,
          celoBalance: formatEther(bal),
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === "altana-setup") {
    const pk = loadPrivateKey();
    const { client, wallet } = await prepareAltanaSmartWallet(pk);
    const out = await quoteAndGrantAltanaSession({
      client,
      wallet,
      adminPrivateKey: pk,
      allowTarget: ERC8004_IDENTITY_REGISTRY,
    });
    console.log(
      JSON.stringify(
        {
          smartWallet: wallet.address,
          quote: out.quote,
          grantStatus: out.result.status,
          legs: out.result.legs,
        },
        null,
        2
      )
    );
    return;
  }

  throw new Error(`Unknown command: ${cmd}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
