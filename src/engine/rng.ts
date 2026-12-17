import { POCKET_COUNT } from './wheelLayout';

export interface RandomSource {
  /** Returns a uniform integer in [0, maxExclusive - 1]. */
  nextInt(maxExclusive: number): number;
  /** Returns a uniform floating-point number in [0, 1). */
  nextFloat(): number;
}

/**
 * Cryptographically secure unbiased RNG using Web Crypto API
 * with rejection sampling to eliminate modulo bias.
 */
export class CryptoRandomSource implements RandomSource {
  private readonly buffer = new Uint32Array(1);

  private nextUint32(): number {
    globalThis.crypto.getRandomValues(this.buffer);
    return this.buffer[0]!;
  }

  nextInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
      throw new Error(`maxExclusive must be a positive integer, got ${maxExclusive}`);
    }
    const uint32Range = 0x1_0000_0000;
    const limit = uint32Range - (uint32Range % maxExclusive);
    let candidate = this.nextUint32();
    while (candidate >= limit) {
      candidate = this.nextUint32();
    }
    return candidate % maxExclusive;
  }

  nextFloat(): number {
    return this.nextUint32() / 0x1_0000_0000;
  }
}

/**
 * Deterministic sequence RNG for unit tests and verification.
 */
export class SequenceRandomSource implements RandomSource {
  private cursor = 0;

  constructor(private readonly sequence: readonly number[]) {
    if (sequence.length === 0) {
      throw new Error('SequenceRandomSource requires at least one value');
    }
  }

  nextInt(maxExclusive: number): number {
    const raw = this.sequence[this.cursor % this.sequence.length]!;
    this.cursor += 1;
    return ((Math.floor(raw) % maxExclusive) + maxExclusive) % maxExclusive;
  }

  nextFloat(): number {
    const raw = this.sequence[this.cursor % this.sequence.length]!;
    this.cursor += 1;
    const frac = raw - Math.floor(raw);
    return frac >= 0 ? frac : frac + 1;
  }
}

export function drawRandomPocketIndex(rng: RandomSource): number {
  return rng.nextInt(POCKET_COUNT);
}
