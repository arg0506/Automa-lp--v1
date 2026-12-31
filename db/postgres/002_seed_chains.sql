-- Idempotent seed script for Automa's 15 supported networks across 5 families
-- (NEAR, EVM, Solana/SVM, Bitcoin/UTXO, Sui/Move) with Circle-verified native USDC contracts.

INSERT INTO chains (chain_id, family, environment, name, native_symbol, native_decimals, explorer_url, finality_confirmations, direct_signing, enabled)
VALUES
  ('near:testnet', 'near', 'testnet', 'NEAR Testnet', 'NEAR', 24, 'https://testnet.nearblocks.io', 1, TRUE, TRUE),
  ('near:mainnet', 'near', 'mainnet', 'NEAR Mainnet', 'NEAR', 24, 'https://nearblocks.io', 1, FALSE, FALSE),
  ('eip155:84532', 'evm', 'testnet', 'Base Sepolia', 'ETH', 18, 'https://sepolia.basescan.org', 2, FALSE, TRUE),
  ('eip155:8453', 'evm', 'mainnet', 'Base', 'ETH', 18, 'https://basescan.org', 2, FALSE, TRUE),
  ('eip155:11155111', 'evm', 'testnet', 'Ethereum Sepolia', 'ETH', 18, 'https://sepolia.etherscan.io', 2, FALSE, TRUE),
  ('eip155:1', 'evm', 'mainnet', 'Ethereum', 'ETH', 18, 'https://etherscan.io', 12, FALSE, TRUE),
  ('eip155:42161', 'evm', 'mainnet', 'Arbitrum One', 'ETH', 18, 'https://arbiscan.io', 2, FALSE, TRUE),
  ('eip155:10', 'evm', 'mainnet', 'Optimism', 'ETH', 18, 'https://optimistic.etherscan.io', 2, FALSE, TRUE),
  ('eip155:137', 'evm', 'mainnet', 'Polygon PoS', 'POL', 18, 'https://polygonscan.com', 5, FALSE, TRUE),
  ('solana:devnet', 'svm', 'testnet', 'Solana Devnet', 'SOL', 9, 'https://solscan.io', 1, FALSE, TRUE),
  ('solana:mainnet', 'svm', 'mainnet', 'Solana', 'SOL', 9, 'https://solscan.io', 1, FALSE, TRUE),
  ('bip122:000000000019d6689c085ae165831e93', 'utxo', 'mainnet', 'Bitcoin', 'BTC', 8, 'https://mempool.space', 3, FALSE, TRUE),
  ('bip122:00000000da84f2bafbbc53dee25a72ae', 'utxo', 'testnet', 'Bitcoin Testnet4', 'BTC', 8, 'https://mempool.space/testnet4', 3, FALSE, TRUE),
  ('sui:mainnet', 'move', 'mainnet', 'Sui', 'SUI', 9, 'https://suiscan.xyz', 1, FALSE, TRUE),
  ('sui:testnet', 'move', 'testnet', 'Sui Testnet', 'SUI', 9, 'https://suiscan.xyz', 1, FALSE, TRUE)
ON CONFLICT (chain_id) DO UPDATE SET
  name = EXCLUDED.name,
  native_symbol = EXCLUDED.native_symbol,
  native_decimals = EXCLUDED.native_decimals,
  explorer_url = EXCLUDED.explorer_url,
  finality_confirmations = EXCLUDED.finality_confirmations,
  direct_signing = EXCLUDED.direct_signing,
  enabled = EXCLUDED.enabled;

INSERT INTO assets (asset_id, chain_id, symbol, decimals, is_native, contract_address, enabled)
VALUES
  ('near:testnet/slip44:397', 'near:testnet', 'NEAR', 24, TRUE, NULL, TRUE),
  ('near:mainnet/slip44:397', 'near:mainnet', 'NEAR', 24, TRUE, NULL, TRUE),
  ('eip155:84532/slip44:60', 'eip155:84532', 'ETH', 18, TRUE, NULL, TRUE),
  ('eip155:84532/erc20:0x036CbD53842c5426634e7929541eC2318f3dCF7e', 'eip155:84532', 'USDC', 6, FALSE, '0x036CbD53842c5426634e7929541eC2318f3dCF7e', TRUE),
  ('eip155:8453/slip44:60', 'eip155:8453', 'ETH', 18, TRUE, NULL, TRUE),
  ('eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 'eip155:8453', 'USDC', 6, FALSE, '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', TRUE),
  ('eip155:11155111/slip44:60', 'eip155:11155111', 'ETH', 18, TRUE, NULL, TRUE),
  ('eip155:11155111/erc20:0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238', 'eip155:11155111', 'USDC', 6, FALSE, '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238', TRUE),
  ('eip155:1/slip44:60', 'eip155:1', 'ETH', 18, TRUE, NULL, TRUE),
  ('eip155:1/erc20:0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 'eip155:1', 'USDC', 6, FALSE, '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', TRUE),
  ('eip155:42161/slip44:60', 'eip155:42161', 'ETH', 18, TRUE, NULL, TRUE),
  ('eip155:42161/erc20:0xaf88d065e77c8cC2239327C5EDb3A432268e5831', 'eip155:42161', 'USDC', 6, FALSE, '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', TRUE),
  ('eip155:10/slip44:60', 'eip155:10', 'ETH', 18, TRUE, NULL, TRUE),
  ('eip155:10/erc20:0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', 'eip155:10', 'USDC', 6, FALSE, '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', TRUE),
  ('eip155:137/slip44:966', 'eip155:137', 'POL', 18, TRUE, NULL, TRUE),
  ('eip155:137/erc20:0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', 'eip155:137', 'USDC', 6, FALSE, '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', TRUE),
  ('solana:devnet/slip44:501', 'solana:devnet', 'SOL', 9, TRUE, NULL, TRUE),
  ('solana:devnet/spl:4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU', 'solana:devnet', 'USDC', 6, FALSE, '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU', TRUE),
  ('solana:mainnet/slip44:501', 'solana:mainnet', 'SOL', 9, TRUE, NULL, TRUE),
  ('solana:mainnet/spl:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'solana:mainnet', 'USDC', 6, FALSE, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', TRUE),
  ('bip122:000000000019d6689c085ae165831e93/slip44:0', 'bip122:000000000019d6689c085ae165831e93', 'BTC', 8, TRUE, NULL, TRUE),
  ('bip122:00000000da84f2bafbbc53dee25a72ae/slip44:1', 'bip122:00000000da84f2bafbbc53dee25a72ae', 'BTC', 8, TRUE, NULL, TRUE),
  ('sui:mainnet/slip44:784', 'sui:mainnet', 'SUI', 9, TRUE, NULL, TRUE),
  ('sui:mainnet/coin:0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC', 'sui:mainnet', 'USDC', 6, FALSE, '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC', TRUE),
  ('sui:testnet/slip44:784', 'sui:testnet', 'SUI', 9, TRUE, NULL, TRUE)
ON CONFLICT (asset_id) DO NOTHING;
