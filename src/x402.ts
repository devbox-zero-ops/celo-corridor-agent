import { ATTRIBUTION_TAG, CELO_CHAIN_ID, CELO_USDT_ADDRESS, X402_PAYTO_ADDRESS } from "./config.js";

export interface X402PaymentRequirement {
  scheme: "exact";
  network: `eip155:${number}`;
  maxAmountRequired: string;
  resource: string;
  description: string;
  mimeType: string;
  payTo: `0x${string}`;
  maxTimeoutSeconds: number;
  asset: `0x${string}`;
  extra: {
    name: string;
    version: string;
    attributionTag: string;
  };
}

export function buildX402Requirement(params: {
  resource: string;
  description: string;
  amountAtomicUsdt: string;
  payTo?: `0x${string}`;
}): X402PaymentRequirement {
  return {
    scheme: "exact",
    network: `eip155:${CELO_CHAIN_ID}`,
    maxAmountRequired: params.amountAtomicUsdt,
    resource: params.resource,
    description: params.description,
    mimeType: "application/json",
    payTo: params.payTo ?? X402_PAYTO_ADDRESS,
    maxTimeoutSeconds: 120,
    asset: CELO_USDT_ADDRESS,
    extra: {
      name: "Tether USD",
      version: "1",
      attributionTag: ATTRIBUTION_TAG,
    },
  };
}

export function validateX402Requirement(req: X402PaymentRequirement): {
  valid: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (req.network !== `eip155:${CELO_CHAIN_ID}`) {
    reasons.push(`Expected network eip155:${CELO_CHAIN_ID}, got ${req.network}`);
  }
  if (!/^0x[a-fA-F0-9]{40}$/.test(req.payTo)) {
    reasons.push("Invalid payTo address");
  }
  if (!/^\d+$/.test(req.maxAmountRequired) || BigInt(req.maxAmountRequired) <= 0n) {
    reasons.push("maxAmountRequired must be a positive integer string");
  }
  if (req.extra.attributionTag !== ATTRIBUTION_TAG) {
    reasons.push(`Expected attributionTag ${ATTRIBUTION_TAG}`);
  }
  return { valid: reasons.length === 0, reasons };
}
