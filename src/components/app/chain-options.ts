import type { ChainFamily, ChainId } from "@/lib/automa/chains/types";
import type { WalletConnectorId } from "@/lib/automa/universal-wallet";

export interface OperatingChainOption {
  id: ChainId;
  family: ChainFamily;
  familyLabel: string;
  name: string;
  shortName: string;
  env: "testnet" | "mainnet";
  logo: string;
  connector: WalletConnectorId;
  directSigning: boolean;
}

export const OPERATING_CHAINS: OperatingChainOption[] = [
  {
    id: "near:testnet",
    family: "near",
    familyLabel: "NEAR",
    name: "NEAR Testnet",
    shortName: "NEAR Testnet",
    env: "testnet",
    logo: "/chains/near.png",
    connector: "meteor",
    directSigning: true,
  },
  {
    id: "near:mainnet",
    family: "near",
    familyLabel: "NEAR",
    name: "NEAR Mainnet",
    shortName: "NEAR",
    env: "mainnet",
    logo: "/chains/near.png",
    connector: "meteor",
    directSigning: true,
  },
  {
    id: "eip155:8453",
    family: "evm",
    familyLabel: "EVM",
    name: "Base",
    shortName: "Base",
    env: "mainnet",
    logo: "/chains/base.png",
    connector: "evm",
    directSigning: false,
  },
  {
    id: "eip155:84532",
    family: "evm",
    familyLabel: "EVM",
    name: "Base Sepolia",
    shortName: "Base Sepolia",
    env: "testnet",
    logo: "/chains/base.png",
    connector: "evm",
    directSigning: false,
  },
  {
    id: "eip155:1",
    family: "evm",
    familyLabel: "EVM",
    name: "Ethereum",
    shortName: "Ethereum",
    env: "mainnet",
    logo: "/chains/ethereum.png",
    connector: "evm",
    directSigning: false,
  },
  {
    id: "eip155:11155111",
    family: "evm",
    familyLabel: "EVM",
    name: "Ethereum Sepolia",
    shortName: "Sepolia",
    env: "testnet",
    logo: "/chains/ethereum.png",
    connector: "evm",
    directSigning: false,
  },
  {
    id: "eip155:42161",
    family: "evm",
    familyLabel: "EVM",
    name: "Arbitrum One",
    shortName: "Arbitrum",
    env: "mainnet",
    logo: "/chains/arbitrum.png",
    connector: "evm",
    directSigning: false,
  },
  {
    id: "eip155:10",
    family: "evm",
    familyLabel: "EVM",
    name: "Optimism",
    shortName: "Optimism",
    env: "mainnet",
    logo: "/chains/optimism.png",
    connector: "evm",
    directSigning: false,
  },
  {
    id: "eip155:137",
    family: "evm",
    familyLabel: "EVM",
    name: "Polygon PoS",
    shortName: "Polygon",
    env: "mainnet",
    logo: "/chains/polygon.png",
    connector: "evm",
    directSigning: false,
  },
  {
    id: "solana:mainnet",
    family: "svm",
    familyLabel: "Solana",
    name: "Solana",
    shortName: "Solana",
    env: "mainnet",
    logo: "/chains/solana.png",
    connector: "solana",
    directSigning: false,
  },
  {
    id: "solana:devnet",
    family: "svm",
    familyLabel: "Solana",
    name: "Solana Devnet",
    shortName: "Solana Devnet",
    env: "testnet",
    logo: "/chains/solana.png",
    connector: "solana",
    directSigning: false,
  },
  {
    id: "bip122:000000000019d6689c085ae165831e93",
    family: "utxo",
    familyLabel: "Bitcoin",
    name: "Bitcoin",
    shortName: "Bitcoin",
    env: "mainnet",
    logo: "/chains/bitcoin.png",
    connector: "bitcoin",
    directSigning: false,
  },
  {
    id: "bip122:00000000da84f2bafbbc53dee25a72ae",
    family: "utxo",
    familyLabel: "Bitcoin",
    name: "Bitcoin Testnet4",
    shortName: "BTC Testnet4",
    env: "testnet",
    logo: "/chains/bitcoin.png",
    connector: "bitcoin",
    directSigning: false,
  },
  {
    id: "sui:mainnet",
    family: "move",
    familyLabel: "Sui",
    name: "Sui",
    shortName: "Sui",
    env: "mainnet",
    logo: "/chains/sui.png",
    connector: "sui",
    directSigning: false,
  },
  {
    id: "sui:testnet",
    family: "move",
    familyLabel: "Sui",
    name: "Sui Testnet",
    shortName: "Sui Testnet",
    env: "testnet",
    logo: "/chains/sui.png",
    connector: "sui",
    directSigning: false,
  },
];

export const CHAIN_FAMILY_GROUPS: Array<{
  family: ChainFamily;
  label: string;
}> = [
  { family: "near", label: "NEAR" },
  { family: "evm", label: "EVM" },
  { family: "svm", label: "Solana" },
  { family: "utxo", label: "Bitcoin" },
  { family: "move", label: "Sui" },
];

export function getOperatingChain(chainId: string): OperatingChainOption {
  return (
    OPERATING_CHAINS.find((c) => c.id === chainId) ?? OPERATING_CHAINS[0]
  );
}
