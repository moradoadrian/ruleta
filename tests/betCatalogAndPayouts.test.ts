import { describe, expect, it } from 'vitest';
import { ALL_BET_SPOTS, BET_CATALOG, getBetSpot } from '../src/engine/betCatalog';
import { evaluateBet, getBetWinProbability, settleRound } from '../src/engine/payoutCalculator';
import type { PocketNumber } from '../src/engine/types';

describe('Double-Zero Roulette Bet Catalog & Payout Calculator', () => {
  it('registers all American Double-Zero inside and outside bet types with unique IDs', () => {
    expect(BET_CATALOG.size).toBe(ALL_BET_SPOTS.length);

    const byType = (type: string) => ALL_BET_SPOTS.filter((s) => s.type === type);
    expect(byType('straight')).toHaveLength(38); // 0, 00, 1..36
    expect(byType('split')).toHaveLength(62); // 5 zero splits + 24 vertical + 33 horizontal
    expect(byType('street')).toHaveLength(15); // 12 standard + 0/1/2 + 0/00/2 + 00/2/3
    expect(byType('corner')).toHaveLength(22);
    expect(byType('basket')).toHaveLength(1); // 0/00/1/2/3
    expect(byType('sixLine')).toHaveLength(11);
    expect(byType('dozen')).toHaveLength(3);
    expect(byType('column')).toHaveLength(3);
    expect(byType('red')).toHaveLength(1);
    expect(byType('black')).toHaveLength(1);
    expect(byType('even')).toHaveLength(1);
    expect(byType('odd')).toHaveLength(1);
    expect(byType('low')).toHaveLength(1);
    expect(byType('high')).toHaveLength(1);
  });

  it('pays official Double-Zero Roulette multipliers accurately', () => {
    const cases: { spotId: string; winning: PocketNumber; losing: PocketNumber; stake: number; expectedProfit: number }[] = [
      { spotId: 'straight-17', winning: 17, losing: '00', stake: 10, expectedProfit: 350 },
      { spotId: 'straight-0', winning: 0, losing: '00', stake: 25, expectedProfit: 875 },
      { spotId: 'straight-00', winning: '00', losing: 0, stake: 25, expectedProfit: 875 },
      { spotId: 'split-0-00', winning: '00', losing: 2, stake: 10, expectedProfit: 170 },
      { spotId: 'split-17-20', winning: 20, losing: 18, stake: 10, expectedProfit: 170 },
      { spotId: 'street-0-00-2', winning: '00', losing: 1, stake: 10, expectedProfit: 110 },
      { spotId: 'street-16-17-18', winning: 18, losing: 19, stake: 10, expectedProfit: 110 },
      { spotId: 'corner-17-18-20-21', winning: 21, losing: 16, stake: 10, expectedProfit: 80 },
      { spotId: 'basket-0-00-1-2-3', winning: '00', losing: 4, stake: 10, expectedProfit: 60 },
      { spotId: 'sixline-13-18', winning: 15, losing: 19, stake: 10, expectedProfit: 50 },
      { spotId: 'dozen-2', winning: 24, losing: 25, stake: 50, expectedProfit: 100 },
      { spotId: 'column-3', winning: 36, losing: 35, stake: 50, expectedProfit: 100 },
      { spotId: 'red', winning: 32, losing: '00', stake: 100, expectedProfit: 100 },
      { spotId: 'black', winning: 15, losing: 0, stake: 100, expectedProfit: 100 },
      { spotId: 'even', winning: 2, losing: '00', stake: 100, expectedProfit: 100 },
      { spotId: 'odd', winning: 35, losing: 0, stake: 100, expectedProfit: 100 },
      { spotId: 'low', winning: 18, losing: 19, stake: 100, expectedProfit: 100 },
      { spotId: 'high', winning: 19, losing: 18, stake: 100, expectedProfit: 100 },
    ];

    for (const c of cases) {
      const winRes = evaluateBet({ spotId: c.spotId, amount: c.stake }, c.winning);
      expect(winRes.won).toBe(true);
      expect(winRes.profit).toBe(c.expectedProfit);
      expect(winRes.totalReturn).toBe(c.stake + c.expectedProfit);

      const loseRes = evaluateBet({ spotId: c.spotId, amount: c.stake }, c.losing);
      expect(loseRes.won).toBe(false);
      expect(loseRes.profit).toBe(0);
      expect(loseRes.totalReturn).toBe(0);
    }
  });

  it('causes all outside bets to lose when either 0 or 00 is drawn', () => {
    const outsideIds = ['dozen-1', 'dozen-2', 'dozen-3', 'column-1', 'column-2', 'column-3', 'red', 'black', 'even', 'odd', 'low', 'high'];
    for (const zero of [0, '00'] as const) {
      for (const id of outsideIds) {
        const res = evaluateBet({ spotId: id, amount: 100 }, zero);
        expect(res.won).toBe(false);
        expect(res.totalReturn).toBe(0);
      }
    }
  });

  it('settles a mixed multi-bet round accurately on 00', () => {
    const round = settleRound(
      [
        { spotId: 'straight-00', amount: 10 }, // wins 350 + 10 = 360
        { spotId: 'split-0-00', amount: 20 }, // wins 340 + 20 = 360
        { spotId: 'basket-0-00-1-2-3', amount: 10 }, // wins 60 + 10 = 70
        { spotId: 'red', amount: 100 }, // loses
      ],
      '00',
    );

    expect(round.totalStake).toBe(140);
    expect(round.totalReturn).toBe(790);
    expect(round.netProfit).toBe(650);
    expect(round.winningSpotIds).toEqual(['straight-00', 'split-0-00', 'basket-0-00-1-2-3']);
  });

  it('computes exact theoretical probabilities on a 38-pocket wheel', () => {
    expect(getBetWinProbability('straight-00')).toBeCloseTo(1 / 38, 10);
    expect(getBetWinProbability('basket-0-00-1-2-3')).toBeCloseTo(5 / 38, 10);
    expect(getBetWinProbability('red')).toBeCloseTo(18 / 38, 10);
    expect(getBetSpot('dozen-1').numbers).toHaveLength(12);
    expect(getBetWinProbability('dozen-1')).toBeCloseTo(12 / 38, 10);
  });
});
