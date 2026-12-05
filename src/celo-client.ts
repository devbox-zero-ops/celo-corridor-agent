import { withAttribution, verifyTx } from "@celo/attribution-tags";
import {
  createPublicClient,
  createWalletClient,
  http,
  type Hex,
  type Transport,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { ATTRIBUTION_TAG, CELO_RPC_URL } from "./config.js";

function defaultCeloTransport(): Transport {
  return http(CELO_RPC_URL, {
    fetchOptions: {
      headers: { "User-Agent": "CeloGuard-Treasury-Agent/1.0" },
    },
  });
}

export function createCeloPublicClient(transport: Transport = defaultCeloTransport()) {
  return createPublicClient({
    chain: celo,
    transport,
  });
}

export type CeloPublicClient = ReturnType<typeof createCeloPublicClient>;

export function createAttributedWalletClient(
  privateKey: Hex,
  transport: Transport = defaultCeloTransport()
) {
  const account = privateKeyToAccount(privateKey);
  return createWalletClient({
    account,
    chain: celo,
    transport,
  }).extend(withAttribution(ATTRIBUTION_TAG));
}

export async function verifyTaggedTx(client: CeloPublicClient, hash: Hex) {
  const result = await verifyTx({ client, hash });
  const codes = result?.codes ?? [];
  return {
    hash,
    tagged: codes.includes(ATTRIBUTION_TAG),
    codes,
    schemaId: result?.schemaId ?? null,
    sender: result?.sender ?? null,
  };
}
