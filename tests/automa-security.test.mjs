import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { ed25519 } from "@noble/curves/ed25519.js";
import { blake2b } from "@noble/hashes/blake2.js";
import { ripemd160 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { bech32 } from "@scure/base";
import bs58 from "bs58";

import { isPrivateOrReservedIp, validateOutboundUrl } from "../src/lib/automa/ssrf.ts";
import { verifyWalletChallengeSignature } from "../src/lib/automa/wallet-signature.ts";
import { checkRateLimit, clientIpFromRequest } from "../src/lib/automa/rate-limit.ts";
import {
  decimalPriceStringToMicroUsdCeil,
  formatMicroUsd,
  tokenRawToMicroUsdCeil,
} from "../src/lib/automa/chains/oracle.ts";
import { deriveMpcPath, prepareMpcSignIntent } from "../src/lib/automa/chains/mpc.ts";

describe("SSRF validator", () => {
  it("blocks private, loopback, CGNAT, metadata, and mapped IPv6 addresses", () => {
    const blocked = [
      "127.0.0.1",
      "0.0.0.0",
      "10.0.0.1",
      "100.64.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "192.168.1.1",
      "198.18.0.1",
      "224.0.0.1",
      "::1",
      "[::1]",
      "::",
      "::ffff:127.0.0.1",
      "::ffff:169.254.169.254",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "2001:db8::1",
    ];
    for (const ip of blocked) {
      assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be blocked`);
    }
  });

  it("allows global public IPs", () => {
    assert.equal(isPrivateOrReservedIp("8.8.8.8"), false);
    assert.equal(isPrivateOrReservedIp("1.1.1.1"), false);
    assert.equal(isPrivateOrReservedIp("2606:4700:4700::1111"), false);
  });

  it("rejects bracketed IPv6 loopback and HTTP URLs", async () => {
    await assert.rejects(() => validateOutboundUrl("https://[::1]/api"));
    await assert.rejects(() => validateOutboundUrl("http://example.com/hook"));
    await assert.rejects(() => validateOutboundUrl("https://user:pass@example.com/hook"));
  });
});

describe("Cryptographic wallet signature verification", () => {
  it("verifies valid EIP-191 EVM signatures and rejects wrong address or tampered msg", () => {
    const kp = secp256k1.keygen();
    const pubUncomp = secp256k1.Point.fromBytes(kp.publicKey).toBytes(false);
    const addr = `0x${Buffer.from(keccak_256(pubUncomp.slice(1)).slice(-20)).toString("hex")}`;
    const message = "Sign in to Automa Console\nNonce: deadbeef";
    const prefix = Buffer.from(`\x19Ethereum Signed Message:\n${Buffer.byteLength(message, "utf8")}`);
    const digest = keccak_256(Buffer.concat([prefix, Buffer.from(message, "utf8")]));
    const recSig = secp256k1.sign(digest, kp.secretKey, { prehash: false, format: "recovered" });
    // Convert @noble v2 (rec || r || s) -> Ethereum personal_sign (r || s || v=27+rec)
    const ethSig = new Uint8Array(65);
    ethSig.set(recSig.slice(1), 0);
    ethSig[64] = recSig[0] + 27;
    const sigHex = `0x${Buffer.from(ethSig).toString("hex")}`;

    const ok = verifyWalletChallengeSignature({ family: "evm", address: addr, message, signature: sigHex });
    assert.equal(ok.verified, true);
    assert.equal(ok.scheme, "eip191");

    assert.throws(() =>
      verifyWalletChallengeSignature({
        family: "evm",
        address: addr,
        message: "Tampered message",
        signature: sigHex,
      }),
    );
    assert.throws(() =>
      verifyWalletChallengeSignature({
        family: "evm",
        address: "0x0000000000000000000000000000000000000001",
        message,
        signature: sigHex,
      }),
    );
  });

  it("verifies valid Solana Ed25519 signatures and rejects missing signature", () => {
    const kp = ed25519.keygen();
    const address = bs58.encode(kp.publicKey);
    const message = "Sign in to Automa Console\nNonce: sol123";
    const sig = ed25519.sign(Buffer.from(message, "utf8"), kp.secretKey);
    const ok = verifyWalletChallengeSignature({
      family: "svm",
      address,
      message,
      signature: Buffer.from(sig).toString("hex"),
    });
    assert.equal(ok.verified, true);
    assert.equal(ok.scheme, "ed25519-solana");

    assert.throws(() =>
      verifyWalletChallengeSignature({ family: "svm", address, message, signature: "" }),
    );
  });

  it("verifies valid Sui Ed25519 signatures and rejects mismatched address", () => {
    const kp = ed25519.keygen();
    const flagged = new Uint8Array(33);
    flagged[0] = 0x00;
    flagged.set(kp.publicKey, 1);
    const address = `0x${Buffer.from(blake2b(flagged, { dkLen: 32 })).toString("hex")}`;
    const message = "Sign in to Automa Console\nNonce: sui456";
    const sig = ed25519.sign(Buffer.from(message, "utf8"), kp.secretKey);
    const ok = verifyWalletChallengeSignature({
      family: "move",
      address,
      message,
      signature: Buffer.from(sig).toString("hex"),
      publicKey: Buffer.from(kp.publicKey).toString("hex"),
    });
    assert.equal(ok.verified, true);
    assert.equal(ok.scheme, "ed25519-sui");

    assert.throws(() =>
      verifyWalletChallengeSignature({
        family: "move",
        address: `0x${"00".repeat(32)}`,
        message,
        signature: Buffer.from(sig).toString("hex"),
        publicKey: Buffer.from(kp.publicKey).toString("hex"),
      }),
    );
  });

  it("verifies valid NEAR NEP-413 signatures and rejects tampered nonce/message", () => {
    const kp = ed25519.keygen();
    const message = "Sign in to Automa Console\nNonce: near123";
    const nonce = Buffer.alloc(32, 0xab);
    const nonceHex = nonce.toString("hex");
    const recipient = "automa";

    const tag = Buffer.alloc(4);
    tag.writeUInt32LE(2147484061, 0);
    const msgBuf = Buffer.from(message, "utf8");
    const msgLen = Buffer.alloc(4);
    msgLen.writeUInt32LE(msgBuf.length, 0);
    const recBuf = Buffer.from(recipient, "utf8");
    const recLen = Buffer.alloc(4);
    recLen.writeUInt32LE(recBuf.length, 0);
    const digest = sha256(
      Buffer.concat([tag, msgLen, msgBuf, nonce, recLen, recBuf, Buffer.from([0])]),
    );
    const sig = ed25519.sign(digest, kp.secretKey);
    const pubB58 = `ed25519:${bs58.encode(kp.publicKey)}`;

    const ok = verifyWalletChallengeSignature({
      family: "near",
      address: "alice.testnet",
      message,
      signature: Buffer.from(sig).toString("base64"),
      publicKey: pubB58,
      nonceHex,
      recipient,
    });
    assert.equal(ok.verified, true);
    assert.equal(ok.scheme, "nep413-near");
    assert.equal(ok.nearPublicKeyBase58, pubB58);

    assert.throws(() =>
      verifyWalletChallengeSignature({
        family: "near",
        address: "alice.testnet",
        message,
        signature: Buffer.from(sig).toString("base64"),
        publicKey: pubB58,
        nonceHex: "cd".repeat(32),
        recipient,
      }),
    );
  });

  it("verifies valid Bitcoin BIP-137 P2WPKH signatures and rejects wrong address", () => {
    const kp = secp256k1.keygen();
    const pubHash = ripemd160(sha256(kp.publicKey));
    const btcAddr = bech32.encode("bc", [0, ...bech32.toWords(pubHash)]);
    const message = "Sign in to Automa Console\nNonce: btc789";
    const msgBuf = Buffer.from(message, "utf8");
    const payload = Buffer.concat([
      Buffer.from("\x18Bitcoin Signed Message:\n", "utf8"),
      Buffer.from([msgBuf.length]),
      msgBuf,
    ]);
    const digest = sha256(sha256(payload));
    const recSig = secp256k1.sign(digest, kp.secretKey, {
      prehash: false,
      format: "recovered",
    });
    const bip137 = new Uint8Array(65);
    bip137[0] = 39 + recSig[0];
    bip137.set(recSig.slice(1), 1);

    const ok = verifyWalletChallengeSignature({
      family: "utxo",
      address: btcAddr,
      message,
      signature: Buffer.from(bip137).toString("base64"),
      isTestnet: false,
    });
    assert.equal(ok.verified, true);
    assert.equal(ok.scheme, "bip137-bitcoin");

    assert.throws(() =>
      verifyWalletChallengeSignature({
        family: "utxo",
        address: "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
        message,
        signature: Buffer.from(bip137).toString("base64"),
        isTestnet: false,
      }),
    );
  });
});

describe("Rate limiter & proxy IP trust", () => {
  it("ignores spoofed X-Forwarded-For unless AUTOMA_TRUST_PROXY=true", () => {
    const prev = process.env.AUTOMA_TRUST_PROXY;
    delete process.env.AUTOMA_TRUST_PROXY;
    const req = new Request("https://example.com", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    assert.equal(clientIpFromRequest(req), "direct");

    process.env.AUTOMA_TRUST_PROXY = "true";
    assert.equal(clientIpFromRequest(req), "5.6.7.8");

    if (prev === undefined) delete process.env.AUTOMA_TRUST_PROXY;
    else process.env.AUTOMA_TRUST_PROXY = prev;
  });

  it("enforces sliding window limit", () => {
    const key = `test-limit-${Date.now()}`;
    assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
    assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
    assert.equal(checkRateLimit(key, 2, 10_000).allowed, false);
  });
});

describe("Oracle integer micro-USD math", () => {
  it("ceiling-rounds decimal strings without floating-point drift", () => {
    assert.equal(decimalPriceStringToMicroUsdCeil("100.123456"), 100123456n);
    assert.equal(decimalPriceStringToMicroUsdCeil("100.1234561"), 100123457n);
    assert.equal(decimalPriceStringToMicroUsdCeil("invalid"), null);
  });

  it("formats tiny non-zero values without hiding them as $0.00", () => {
    assert.equal(formatMicroUsd(500n), "$0.0005");
    assert.equal(formatMicroUsd(12340000n), "$12.34");
    assert.equal(formatMicroUsd(0n), "$0.00");
  });

  it("computes conservative ceiling USD conversion", () => {
    assert.equal(tokenRawToMicroUsdCeil(1n, 6, 1_000_000n), 1n);
    assert.equal(tokenRawToMicroUsdCeil(1n, 18, 1_000_000n), 1n);
    assert.equal(tokenRawToMicroUsdCeil(0n, 6, 1_000_000n), 0n);
  });
});

describe("MPC path hashing & payload_v2 dry-run", () => {
  it("produces distinct paths for UUIDs sharing a 24-char prefix", () => {
    const p1 = deriveMpcPath({
      userId: "12345678-1234-1234-1234-aaaaaaaaaaaa",
      agentSlug: "agent-alpha",
      chainId: "eip155:8453",
    });
    const p2 = deriveMpcPath({
      userId: "12345678-1234-1234-1234-bbbbbbbbbbbb",
      agentSlug: "agent-alpha",
      chainId: "eip155:8453",
    });
    assert.notEqual(p1, p2);
  });

  it("always returns dry-run readyToBroadcast=false with payload_v2 and 300 TGas", () => {
    const evm = prepareMpcSignIntent({
      userId: "u1",
      agentSlug: "bot",
      chainId: "eip155:8453",
      unsignedTxPayload: "0xdeadbeef",
    });
    assert.equal(evm.readyToBroadcast, false);
    assert.equal(evm.dryRunOnly, true);
    assert.equal(evm.nearCallPreview.gas, "300000000000000");
    assert.ok("Ecdsa" in evm.nearCallPreview.args.request.payload_v2);

    const sol = prepareMpcSignIntent({
      userId: "u1",
      agentSlug: "bot",
      chainId: "solana:devnet",
      unsignedTxPayload: "sol-tx",
    });
    assert.ok("Eddsa" in sol.nearCallPreview.args.request.payload_v2);
  });
});
