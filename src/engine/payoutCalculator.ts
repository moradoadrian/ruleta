import { getBetSpot } from './betCatalog';
import type { BetSettlement, PlacedBet, PocketNumber } from './types';
import { POCKET_COUNT } from './wheelLayout';

const FIRE_BLAZE_ELIGIBLE_TYPES = new Set(['straight', 'split', 'street', 'corner', 'basket']);

export interface RoundSettlement {
  readonly totalStake: number;
  readonly totalReturn: number;
  readonly netProfit: number;
  readonly settlements: readonly BetSettlement[];
  readonly winningSpotIds: readonly string[];
}

export function evaluateBet(
  bet: PlacedBet,
  winningNumber: PocketNumber,
  fireBlazeMultiplier: number | null = null,
): BetSettlement {
  const spot = getBetSpot(bet.spotId);
  const won = spot.numbers.includes(winningNumber);

  let effectiveMultiplier = spot.payoutMultiplier;
  if (won && fireBlazeMultiplier && FIRE_BLAZE_ELIGIBLE_TYPES.has(spot.type)) {
    const scaled = Math.max(
      spot.payoutMultiplier,
      Math.round(fireBlazeMultiplier / spot.numbers.length),
    );
    effectiveMultiplier = scaled;
  }

  const profit = won ? bet.amount * effectiveMultiplier : 0;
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
  fireBlazeMultiplier: number | null = null,
): RoundSettlement {
  let totalStake = 0;
  let totalReturn = 0;
  const settlements: BetSettlement[] = [];
  const winningSpotIds: string[] = [];

  for (const bet of bets) {
    const result = evaluateBet(bet, winningNumber, fireBlazeMultiplier);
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
