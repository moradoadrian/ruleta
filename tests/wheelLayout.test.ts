import { describe, expect, it } from 'vitest';
import {
  AMERICAN_WHEEL_SEQUENCE,
  BLACK_NUMBERS,
  getImmediateNeighbors,
  getPocketByIndex,
  getPocketColor,
  getPocketIndex,
  getWheelNeighbors,
  ORDERED_POCKETS,
  POCKET_COUNT,
  RED_NUMBERS,
} from '../src/engine/wheelLayout';

describe('American Double-Zero Roulette Wheel Layout (0 & 00)', () => {
  it('contains all 38 unique pockets: 0, 00, and 1 to 36', () => {
    expect(AMERICAN_WHEEL_SEQUENCE).toHaveLength(POCKET_COUNT);
    expect(POCKET_COUNT).toBe(38);
    expect(ORDERED_POCKETS).toHaveLength(38);

    const unique = new Set(AMERICAN_WHEEL_SEQUENCE);
    expect(unique.size).toBe(38);
    expect(unique.has(0)).toBe(true);
    expect(unique.has('00')).toBe(true);
    for (let n = 1; n <= 36; n += 1) {
      expect(unique.has(n as never)).toBe(true);
    }
  });

  it('matches the authentic American Double-Zero sequence with 0 and 00 directly opposite', () => {
    expect(AMERICAN_WHEEL_SEQUENCE).toEqual([
      0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1,
      '00', 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2,
    ]);
    expect(getPocketIndex(0)).toBe(0);
    expect(getPocketIndex('00')).toBe(19);
  });

  it('has 2 green, 18 red, and 18 black pockets with alternating colors between 0 and 00', () => {
    expect(RED_NUMBERS.size).toBe(18);
    expect(BLACK_NUMBERS.size).toBe(18);
    expect(getPocketColor(0)).toBe('green');
    expect(getPocketColor('00')).toBe('green');

    // First half (1..18): starts black (28), alternates black/red
    for (let i = 1; i <= 18; i += 1) {
      const expected = i % 2 === 1 ? 'black' : 'red';
      expect(getPocketColor(AMERICAN_WHEEL_SEQUENCE[i]!)).toBe(expected);
    }
    // Second half (20..37): starts red (27), alternates red/black
    for (let i = 20; i <= 37; i += 1) {
      const expected = i % 2 === 0 ? 'red' : 'black';
      expect(getPocketColor(AMERICAN_WHEEL_SEQUENCE[i]!)).toBe(expected);
    }
  });

  it('maps pocket identifiers and indices consistently', () => {
    AMERICAN_WHEEL_SEQUENCE.forEach((pocket, idx) => {
      expect(getPocketIndex(pocket)).toBe(idx);
      expect(getPocketByIndex(idx)).toBe(pocket);
    });
  });

  it('resolves exact physical wheel neighbors around any pocket including wrap-around at 0', () => {
    expect(getWheelNeighbors(31, 2)).toEqual([8, 19, 31, 18, 6]);
    expect(getImmediateNeighbors(31)).toEqual({ left: 19, right: 18 });
    expect(getWheelNeighbors(0, 1)).toEqual([2, 0, 28]);
    expect(getImmediateNeighbors('00')).toEqual({ left: 1, right: 27 });
  });
});
