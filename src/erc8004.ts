import { decodeEventLog, parseAbi, type Address, type TransactionReceipt } from "viem";
import type { CeloPublicClient } from "./celo-client.js";
import { ERC8004_IDENTITY_REGISTRY } from "./config.js";

export const ERC8004_ABI = parseAbi([
  "function register(string agentURI) returns (uint256 agentId)",
  "function setAgentURI(uint256 agentId, string newURI)",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function balanceOf(address owner) view returns (uint256)",
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)",
  "event Registered(uint256 indexed agentId, string agentURI, address indexed owner)",
]);

export async function readRegistryMetadata(client: CeloPublicClient) {
  const [name, symbol] = await Promise.all([
    client.readContract({
      address: ERC8004_IDENTITY_REGISTRY,
      abi: ERC8004_ABI,
      functionName: "name",
    }),
    client.readContract({
      address: ERC8004_IDENTITY_REGISTRY,
      abi: ERC8004_ABI,
      functionName: "symbol",
    }),
  ]);
  return { registry: ERC8004_IDENTITY_REGISTRY, name, symbol };
}

export async function readAgentBalance(client: CeloPublicClient, owner: Address): Promise<bigint> {
  return client.readContract({
    address: ERC8004_IDENTITY_REGISTRY,
    abi: ERC8004_ABI,
    functionName: "balanceOf",
    args: [owner],
  });
}

export async function readAgentIdentity(client: CeloPublicClient, agentId: bigint) {
  const [owner, uri] = await Promise.all([
    client.readContract({
      address: ERC8004_IDENTITY_REGISTRY,
      abi: ERC8004_ABI,
      functionName: "ownerOf",
      args: [agentId],
    }),
    client.readContract({
      address: ERC8004_IDENTITY_REGISTRY,
      abi: ERC8004_ABI,
      functionName: "tokenURI",
      args: [agentId],
    }),
  ]);
  return { agentId: agentId.toString(), owner, agentURI: uri };
}

export function extractAgentIdFromReceipt(receipt: TransactionReceipt): bigint | null {
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== ERC8004_IDENTITY_REGISTRY.toLowerCase()) continue;
    try {
      const decoded = decodeEventLog({
        abi: ERC8004_ABI,
        data: log.data,
        topics: log.topics,
      });
      if (decoded.eventName === "Registered") {
        return decoded.args.agentId;
      }
      if (decoded.eventName === "Transfer" && decoded.args.from === "0x0000000000000000000000000000000000000000") {
        return decoded.args.tokenId;
      }
    } catch {
      // Ignore unrelated event signatures
    }
  }
  return null;
}
