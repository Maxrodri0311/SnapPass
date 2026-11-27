// ============================================================================
// SnapPass — Ephemeral Ed25519 Browser Wallet & Optional Phantom Adapter
// ============================================================================

import { Keypair, PublicKey, Transaction } from '@solana/web3.js';

const EPHEMERAL_STORAGE_KEY = 'snappass_ephemeral_keypair_v1';

export interface PhantomProvider {
  isPhantom?: boolean;
  publicKey?: PublicKey;
  isConnected?: boolean;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: PublicKey }>;
  disconnect: () => Promise<void>;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
}

declare global {
  interface Window {
    solana?: PhantomProvider;
    phantom?: {
      solana?: PhantomProvider;
    };
  }
}

export function getOrCreateEphemeralKeypair(): Keypair {
  try {
    const stored = localStorage.getItem(EPHEMERAL_STORAGE_KEY);
    if (stored) {
      const secretArray: number[] = JSON.parse(stored);
      if (Array.isArray(secretArray) && secretArray.length === 64) {
        return Keypair.fromSecretKey(Uint8Array.from(secretArray));
      }
    }
  } catch {
    localStorage.removeItem(EPHEMERAL_STORAGE_KEY);
  }

  const fresh = Keypair.generate();
  localStorage.setItem(
    EPHEMERAL_STORAGE_KEY,
    JSON.stringify(Array.from(fresh.secretKey))
  );
  return fresh;
}

export function rotateEphemeralKeypair(): Keypair {
  localStorage.removeItem(EPHEMERAL_STORAGE_KEY);
  return getOrCreateEphemeralKeypair();
}

export function getEphemeralSecretHex(kp: Keypair): string {
  return Array.from(kp.secretKey)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getPhantomProvider(): PhantomProvider | null {
  if (typeof window === 'undefined') return null;
  const provider = window.phantom?.solana || window.solana;
  if (provider?.isPhantom) {
    return provider;
  }
  return null;
}

export function shortenAddress(address: string, chars = 4): string {
  if (!address || address.length <= chars * 2 + 3) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}
