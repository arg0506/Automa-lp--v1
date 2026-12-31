"use client";

import type { NearNetwork } from "./types";

let meteorInstancePromise: Promise<import("@meteorwallet/sdk").MeteorConnect> | null =
  null;

async function getMeteorConnect() {
  if (typeof window === "undefined") {
    throw new Error("Meteor Wallet is only available in the browser.");
  }
  if (!meteorInstancePromise) {
    meteorInstancePromise = (async () => {
      const { MeteorConnect, webpage_local_storage } = await import(
        "@meteorwallet/sdk"
      );
      const meteor = new MeteorConnect();
      await meteor.initialize({
        storage: webpage_local_storage,
        mobileBridge: {
          enabled: true,
          partnerMetadata: {
            name: "Automa",
            description: "Financial infrastructure for autonomous AI agents on NEAR.",
            iconUrl: `${window.location.origin}/icon.png`,
            originUrl: window.location.origin,
          },
        },
      });
      return meteor;
    })().catch((err) => {
      meteorInstancePromise = null;
      throw err;
    });
  }
  return meteorInstancePromise;
}

export interface MeteorSignInResult {
  accountId: string;
  publicKey?: string;
}

/**
 * Prompts the official Meteor Wallet SDK popup (supports Meteor Web,
 * Browser Extension, and Meteor Mobile) and returns the connected NEAR account.
 */
export async function connectWithMeteorWallet(
  network: NearNetwork,
): Promise<MeteorSignInResult> {
  const meteor = await getMeteorConnect();
  const signInAction = await meteor.createAction({
    id: "near::sign_in",
    input: {
      target: {
        blockchain: "near",
        network,
      },
    },
  });
  const account = await signInAction.promptForExecution();
  const accountId = account?.identifier?.accountId;
  if (!accountId) {
    throw new Error("Meteor Wallet did not return a NEAR account ID.");
  }
  const firstKey = account.publicKeys?.[0];
  const publicKey =
    typeof firstKey === "string"
      ? firstKey
      : firstKey && typeof firstKey === "object" && "toString" in firstKey
        ? String(firstKey)
        : undefined;

  return {
    accountId,
    publicKey,
  };
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Signs a real NEP-413 challenge message via Meteor Wallet SDK (`near::sign_message`).
 */
export async function signMessageWithMeteorWallet(params: {
  accountId: string;
  network: NearNetwork;
  message: string;
  recipient: string;
  nonceHex: string;
}): Promise<{ signature: string; publicKey: string }> {
  const meteor = await getMeteorConnect();
  const nonce = hexToBytes(params.nonceHex);
  const action = await meteor.createAction({
    id: "near::sign_message",
    input: {
      target: {
        blockchain: "near",
        network: params.network,
        accountId: params.accountId,
      },
      messageParams: {
        message: params.message,
        recipient: params.recipient,
        nonce,
      },
    },
  });
  const signed = await action.promptForExecution();
  if (!signed?.signature || !signed?.publicKey) {
    throw new Error("Meteor Wallet did not return a signed NEP-413 message.");
  }
  const sigBytes = signed.signature;
  const sigStr =
    typeof sigBytes === "string"
      ? sigBytes
      : Array.from(sigBytes)
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
  return {
    signature: sigStr,
    publicKey:
      typeof signed.publicKey === "string"
        ? signed.publicKey
        : signed.publicKey.toString(),
  };
}
