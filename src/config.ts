export const CELO_CHAIN_ID = 42220 as const;
export const CELO_RPC_URL = process.env.CELO_RPC_URL || "https://forno.celo.org";
export const CELOSCAN_BASE_URL = "https://celoscan.io";

export const ATTRIBUTION_TAG = "celo_958b87119970" as const;

export const ERC8004_IDENTITY_REGISTRY =
  "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" as const;
export const ERC8004_REPUTATION_REGISTRY =
  "0x8004BAa17C55a88189AE136b182e5fdA19dE9b63" as const;

export const CELO_USDT_ADDRESS =
  "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e" as const;
export const CELO_USDC_ADDRESS =
  "0xcebA9300f2b948710d2653dD7B07f33A8B32118C" as const;

export const AGENT_WALLET_ADDRESS =
  "0xe4c8739bCC488bD98978CE976511735e0499d432" as const;
export const X402_PAYTO_ADDRESS = AGENT_WALLET_ADDRESS;

export const TEXTILE_FX_BASE_URL = "https://api.textilecredit.com/v2" as const;

export const AGENT_URI =
  "https://devbox-zero-ops.github.io/celo-corridor-agent/agent.json" as const;

export const KNOWN_CELO_TOKENS: Record<
  string,
  { symbol: string; decimals: number; name: string }
> = {
  "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e": {
    symbol: "USDT",
    decimals: 6,
    name: "Tether USD (Celo)",
  },
  "0xceba9300f2b948710d2653dd7b07f33a8b32118c": {
    symbol: "USDC",
    decimals: 6,
    name: "USD Coin (Celo)",
  },
  "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f": {
    symbol: "cNGN",
    decimals: 6,
    name: "Compliant Nigerian Naira (Celo)",
  },
  "0x0dc4f92879b7670e5f4e4e6e3c801d229129d90d": {
    symbol: "IDRX",
    decimals: 18,
    name: "Indonesian Rupiah Stablecoin",
  },
  "0x1e60a8a3b45f351e1e5a1d5e3c1b3a6e7c7b9c2b": {
    symbol: "wARS",
    decimals: 18,
    name: "Wrapped Argentine Peso",
  },
};

export interface PolicyGuardrails {
  maxPerTxUsd: number;
  dailyCapUsd: number;
  maxSlippageBps: number;
  allowlistedTokens: string[];
}

export const DEFAULT_POLICY: PolicyGuardrails = {
  maxPerTxUsd: 250,
  dailyCapUsd: 1000,
  maxSlippageBps: 75,
  allowlistedTokens: [
    "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e",
    "0xceba9300f2b948710d2653dd7b07f33a8b32118c",
    "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f",
    "0x0dc4f92879b7670e5f4e4e6e3c801d229129d90d",
  ],
};
