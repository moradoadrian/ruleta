import { getBetSpot } from './betCatalog';
import type { BetSettlement, PlacedBet, PocketNumber } from './types';
import { POCKET_COUNT } from './wheelLayout';

export interface RoundSettlement {
  readonly totalStake: number;
  readonly totalReturn: number;
  readonly netProfit: number;
  readonly settlements: readonly BetSettlement[];
  readonly winningSpotIds: readonly string[];
}

export function evaluateBet(bet: PlacedBet, winningNumber: PocketNumber): BetSettlement {
  const spot = getBetSpot(bet.spotId);
  const won = spot.numbers.includes(winningNumber);
  const profit = won ? bet.amount * spot.payoutMultiplier : 0;
  const totalReturn = won ? bet.amount + profit : 0;

  return {
    spotId: bet.spotId,
    spot,
    stake: bet.amount,
    won,
    profit,
    totalReturn,
  };
}

export function settleRound(
  bets: readonly PlacedBet[],
  winningNumber: PocketNumber,
): RoundSettlement {
  let totalStake = 0;
  let totalReturn = 0;
  const settlements: BetSettlement[] = [];
  const winningSpotIds: string[] = [];

  for (const bet of bets) {
    const result = evaluateBet(bet, winningNumber);
    settlements.push(result);
    totalStake += result.stake;
    totalReturn += result.totalReturn;
    if (result.won) {
      winningSpotIds.push(result.spotId);
    }
  }

  return {
    totalStake,
    totalReturn,
    netProfit: totalReturn - totalStake,
    settlements,
    winningSpotIds,
  };
}

export function getPotentialPayout(bet: PlacedBet): {
  readonly profit: number;
  readonly totalReturn: number;
} {
  const spot = getBetSpot(bet.spotId);
  const profit = bet.amount * spot.payoutMultiplier;
  return {
    profit,
    totalReturn: bet.amount + profit,
  };
}

/**
 * Exact theoretical win probability for a bet on American Double-Zero roulette (38 pockets).
 */
export function getBetWinProbability(spotId: string): number {
  const spot = getBetSpot(spotId);
  return spot.numbers.length / POCKET_COUNT;
}
