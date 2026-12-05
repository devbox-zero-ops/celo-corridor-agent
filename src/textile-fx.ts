import {
  CELO_CHAIN_ID,
  DEFAULT_POLICY,
  KNOWN_CELO_TOKENS,
  TEXTILE_FX_BASE_URL,
  type PolicyGuardrails,
} from "./config.js";

export interface TextileLevel {
  sellAmount: string;
  buyAmount: string;
}

export interface TextilePair {
  sellToken: string;
  buyToken: string;
  sellDecimals: number;
  buyDecimals: number;
  minSellAmount: string;
  maxSellAmount: string;
  levels: TextileLevel[];
}

export interface FormattedCorridor {
  pair: string;
  sellToken: string;
  buyToken: string;
  sellSymbol: string;
  buySymbol: string;
  minSellHuman: string;
  maxSellHuman: string;
  indicativeRate: string;
}

function formatAtomic(amount: string, decimals: number): string {
  const value = BigInt(amount);
  const divisor = 10n ** BigInt(decimals);
  const whole = value / divisor;
  const frac = (value % divisor).toString().padStart(decimals, "0").slice(0, 4);
  return `${whole.toString()}.${frac}`;
}

export function tokenSymbol(address: string): string {
  const hit = KNOWN_CELO_TOKENS[address.toLowerCase()];
  if (hit) return hit.symbol;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export async function fetchCeloCorridors(
  fetchImpl: typeof fetch = fetch
): Promise<{
  asOf: string;
  chainId: number;
  pairs: TextilePair[];
  formatted: FormattedCorridor[];
}> {
  const res = await fetchImpl(`${TEXTILE_FX_BASE_URL}/rfq/levels?chainId=${CELO_CHAIN_ID}`, {
    headers: { Accept: "application/json", "User-Agent": "CeloGuard-Treasury-Agent/1.0" },
  });
  if (!res.ok) {
    throw new Error(`Textile FX levels failed: HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    data: { chainId: number; asOf: string; pairs: TextilePair[] };
  };
  const pairs = json.data.pairs ?? [];
  const formatted: FormattedCorridor[] = pairs.map((p) => {
    const sellSymbol = tokenSymbol(p.sellToken);
    const buySymbol = tokenSymbol(p.buyToken);
    const first = p.levels[0];
    let indicativeRate = "N/A";
    if (first && BigInt(first.sellAmount) > 0n) {
      const sellFloat = Number(first.sellAmount) / 10 ** p.sellDecimals;
      const buyFloat = Number(first.buyAmount) / 10 ** p.buyDecimals;
      if (sellFloat > 0) indicativeRate = (buyFloat / sellFloat).toFixed(6);
    }
    return {
      pair: `${sellSymbol}/${buySymbol}`,
      sellToken: p.sellToken,
      buyToken: p.buyToken,
      sellSymbol,
      buySymbol,
      minSellHuman: formatAtomic(p.minSellAmount, p.sellDecimals),
      maxSellHuman: formatAtomic(p.maxSellAmount, p.sellDecimals),
      indicativeRate,
    };
  });
  return { asOf: json.data.asOf, chainId: json.data.chainId, pairs, formatted };
}

export function evaluateCorridorPolicy(params: {
  sellToken: string;
  buyToken: string;
  notionalUsd: number;
  slippageBps: number;
  policy?: PolicyGuardrails;
}): { allowed: boolean; reasons: string[] } {
  const policy = params.policy ?? DEFAULT_POLICY;
  const reasons: string[] = [];
  const allow = new Set(policy.allowlistedTokens.map((t) => t.toLowerCase()));
  if (!allow.has(params.sellToken.toLowerCase())) {
    reasons.push(`Sell token ${params.sellToken} is not in allowlist`);
  }
  if (!allow.has(params.buyToken.toLowerCase())) {
    reasons.push(`Buy token ${params.buyToken} is not in allowlist`);
  }
  if (params.notionalUsd <= 0 || params.notionalUsd > policy.maxPerTxUsd) {
    reasons.push(
      `Notional $${params.notionalUsd} exceeds per-tx cap $${policy.maxPerTxUsd}`
    );
  }
  if (params.slippageBps > policy.maxSlippageBps) {
    reasons.push(
      `Slippage ${params.slippageBps} bps exceeds max ${policy.maxSlippageBps} bps`
    );
  }
  return { allowed: reasons.length === 0, reasons };
}
