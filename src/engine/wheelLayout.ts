import type { PocketColor, PocketNumber } from './types';

/**
 * Official American Double-Zero roulette wheel sequence (38 pockets, clockwise from 0).
 * 0 sits at index 0 and 00 sits directly opposite at index 19 (180 degrees).
 */
export const AMERICAN_WHEEL_SEQUENCE: readonly PocketNumber[] = [
  0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1,
  '00', 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2,
] as const;

/** Ordered pocket list for UI heatmaps and statistics (0, 00, 1..36). */
export const ORDERED_POCKETS: readonly PocketNumber[] = [
  0,
  '00',
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
  13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
  25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
] as const;

export const POCKET_COUNT = 38;
export const POCKET_ARC = (Math.PI * 2) / POCKET_COUNT;

export const RED_NUMBERS: ReadonlySet<PocketNumber> = new Set<PocketNumber>([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export const BLACK_NUMBERS: ReadonlySet<PocketNumber> = new Set<PocketNumber>([
  2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35,
]);

const POCKET_INDEX_MAP = new Map<PocketNumber, number>(
  AMERICAN_WHEEL_SEQUENCE.map((num, idx) => [num, idx]),
);

export function isZeroPocket(num: PocketNumber): boolean {
  return num === 0 || num === '00';
}

export function isPocketNumber(value: unknown): value is PocketNumber {
  if (value === '00') return true;
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 36;
}

export function getPocketColor(num: PocketNumber): PocketColor {
  if (isZeroPocket(num)) return 'green';
  return RED_NUMBERS.has(num) ? 'red' : 'black';
}

export function getPocketIndex(num: PocketNumber): number {
  const idx = POCKET_INDEX_MAP.get(num);
  if (idx === undefined) {
    throw new Error(`Invalid Double-Zero roulette pocket number: ${String(num)}`);
  }
  return idx;
}

export function getPocketByIndex(index: number): PocketNumber {
  const normalized = ((index % POCKET_COUNT) + POCKET_COUNT) % POCKET_COUNT;
  const num = AMERICAN_WHEEL_SEQUENCE[normalized];
  if (num === undefined) {
    throw new Error(`Invalid pocket index: ${index}`);
  }
  return num;
}

/**
 * Returns the local angular center (in radians) of a pocket on the rotor
 * when rotor rotation = 0. Pocket 0 sits at 12 o'clock (-PI / 2).
 */
export function getPocketLocalAngle(pocketIndex: number): number {
  return -Math.PI / 2 + pocketIndex * POCKET_ARC;
}

export function getNumberDozen(num: PocketNumber): 1 | 2 | 3 | null {
  if (typeof num !== 'number' || num === 0) return null;
  if (num <= 12) return 1;
  if (num <= 24) return 2;
  return 3;
}

export function getNumberColumn(num: PocketNumber): 1 | 2 | 3 | null {
  if (typeof num !== 'number' || num === 0) return null;
  const mod = num % 3;
  if (mod === 1) return 1;
  if (mod === 2) return 2;
  return 3;
}

export function isEvenNumber(num: PocketNumber): boolean {
  return typeof num === 'number' && num !== 0 && num % 2 === 0;
}

export function isOddNumber(num: PocketNumber): boolean {
  return typeof num === 'number' && num !== 0 && num % 2 === 1;
}

export function isLowNumber(num: PocketNumber): boolean {
  return typeof num === 'number' && num >= 1 && num <= 18;
}

export function isHighNumber(num: PocketNumber): boolean {
  return typeof num === 'number' && num >= 19 && num <= 36;
}

/**
 * Returns the physical wheel neighbors around `center` on the 38-pocket cylinder.
 * Ordered left-to-right: [...leftNeighbors, center, ...rightNeighbors].
 */
export function getWheelNeighbors(center: PocketNumber, radius: number = 2): readonly PocketNumber[] {
  const safeRadius = Math.max(0, Math.min(8, Math.floor(radius)));
  const idx = getPocketIndex(center);
  const result: PocketNumber[] = [];
  for (let offset = -safeRadius; offset <= safeRadius; offset += 1) {
    result.push(getPocketByIndex(idx + offset));
  }
  return result;
}

/**
 * Returns the immediate left and right wheel neighbors of a pocket (for the 3-pocket win callout).
 */
export function getImmediateNeighbors(center: PocketNumber): {
  readonly left: PocketNumber;
  readonly right: PocketNumber;
} {
  const idx = getPocketIndex(center);
  return {
    left: getPocketByIndex(idx - 1),
    right: getPocketByIndex(idx + 1),
  };
}
