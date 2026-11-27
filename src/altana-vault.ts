import {
  CELO,
  createClient,
  signerFromPrivateKey,
  type Client,
  type SessionPermissions,
  type Wallet,
} from "@altananetwork/sdk";
import type { Address, Hex } from "viem";
import { ATTRIBUTION_TAG, CELO_CHAIN_ID, CELO_USDT_ADDRESS } from "./config.js";

export function createAltanaCeloClient(): Client {
  return createClient({
    chains: [CELO],
    defaultChainId: CELO_CHAIN_ID,
    appCode: ATTRIBUTION_TAG,
    agentIdentity: false,
  });
}

export async function prepareAltanaSmartWallet(adminPrivateKey: Hex) {
  const client = createAltanaCeloClient();
  const admin = signerFromPrivateKey(adminPrivateKey);
  const wallet = await client.createWallet({ signer: admin });
  return { client, admin, wallet };
}

export function buildDefaultContractorPermissions(params: {
  allowTarget: Address;
  dailyUsdtLimit?: bigint;
}): SessionPermissions {
  return {
    calls: [{ to: params.allowTarget }],
    spend: [
      {
        token: CELO_USDT_ADDRESS,
        limit: params.dailyUsdtLimit ?? 250n * 10n ** 6n,
        period: "day",
      },
    ],
  };
}

export async function quoteAndGrantAltanaSession(params: {
  client: Client;
  wallet: Wallet;
  adminPrivateKey: Hex;
  allowTarget: Address;
  ttlSeconds?: number;
}) {
  const admin = signerFromPrivateKey(params.adminPrivateKey);
  const permissions = buildDefaultContractorPermissions({
    allowTarget: params.allowTarget,
  });
  const expiry = Math.floor(Date.now() / 1000) + (params.ttlSeconds ?? 7 * 24 * 60 * 60);

  const quote = await params.client.quoteGrantSession({
    wallet: params.wallet,
    signer: admin,
    permissions,
    expiry,
    chainId: CELO_CHAIN_ID,
  });

  const result = await params.client.grantSession({
    wallet: params.wallet,
    signer: admin,
    permissions,
    expiry,
    chainId: CELO_CHAIN_ID,
  });

  return { quote, result, expiry };
}
