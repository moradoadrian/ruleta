export type NumericPocket =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18
  | 19
  | 20
  | 21
  | 22
  | 23
  | 24
  | 25
  | 26
  | 27
  | 28
  | 29
  | 30
  | 31
  | 32
  | 33
  | 34
  | 35
  | 36;

export type PocketNumber = NumericPocket | '00';

export type PocketColor = 'green' | 'red' | 'black';

export type BetType =
  | 'straight'
  | 'split'
  | 'street'
  | 'corner'
  | 'basket'
  | 'sixLine'
  | 'dozen'
  | 'column'
  | 'red'
  | 'black'
  | 'even'
  | 'odd'
  | 'low'
  | 'high';

export type BetCategory = 'inside' | 'outside';

export interface BetSpot {
  readonly id: string;
  readonly type: BetType;
  readonly category: BetCategory;
  readonly label: string;
  readonly shortLabel: string;
  readonly numbers: readonly PocketNumber[];
  readonly payoutMultiplier: number;
}

export const CHIP_DENOMINATIONS = [1, 5, 25, 100, 500, 1000] as const;
export type ChipDenomination = (typeof CHIP_DENOMINATIONS)[number];

export interface PlacedBet {
  readonly spotId: string;
  readonly amount: number;
}

export interface BetSettlement {
  readonly spotId: string;
  readonly spot: BetSpot;
  readonly stake: number;
  readonly won: boolean;
  readonly profit: number;
  readonly totalReturn: number;
}

export interface FireBlazeNumber {
  readonly number: PocketNumber;
  readonly multiplier: number;
}

export interface FavoriteBetPreset {
  readonly id: string;
  readonly name: string;
  readonly bets: readonly PlacedBet[];
}

export interface PendingSpin {
  readonly spinId: number;
  readonly winningNumber: PocketNumber;
  readonly color: PocketColor;
  readonly pocketIndex: number;
  readonly totalStake: number;
  readonly fireBlazeNumbers: readonly FireBlazeNumber[];
}

export interface SpinOutcome {
  readonly spinId: number;
  readonly timestamp: number;
  readonly winningNumber: PocketNumber;
  readonly color: PocketColor;
  readonly pocketIndex: number;
  readonly totalStake: number;
  readonly totalReturn: number;
  readonly netProfit: number;
  readonly settlements: readonly BetSettlement[];
  readonly winningSpotIds: readonly string[];
  readonly fireBlazeNumbers: readonly FireBlazeNumber[];
  readonly fireBlazeHitMultiplier: number | null;
}

export type GamePhase = 'betting' | 'spinning' | 'payout';

export interface NumberFrequency {
  readonly number: PocketNumber;
  readonly color: PocketColor;
  readonly count: number;
  readonly percentage: number;
}

export interface GameStatistics {
  readonly totalSpins: number;
  readonly redCount: number;
  readonly blackCount: number;
  readonly greenCount: number;
  readonly zeroCount: number;
  readonly doubleZeroCount: number;
  readonly redPct: number;
  readonly blackPct: number;
  readonly greenPct: number;
  readonly zeroPct: number;
  readonly doubleZeroPct: number;
  readonly evenCount: number;
  readonly oddCount: number;
  readonly evenPct: number;
  readonly oddPct: number;
  readonly lowCount: number;
  readonly highCount: number;
  readonly lowPct: number;
  readonly highPct: number;
  readonly dozenCounts: readonly [number, number, number];
  readonly dozenPcts: readonly [number, number, number];
  readonly columnCounts: readonly [number, number, number];
  readonly columnPcts: readonly [number, number, number];
  readonly frequencies: readonly NumberFrequency[];
  readonly hotNumbers: readonly NumberFrequency[];
  readonly coldNumbers: readonly NumberFrequency[];
}

export interface ActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly insufficientFunds?: boolean;
}

export interface EngineSnapshot {
  readonly phase: GamePhase;
  readonly balance: number;
  readonly selectedChip: ChipDenomination;
  readonly activeBets: readonly PlacedBet[];
  readonly totalBet: number;
  readonly canUndo: boolean;
  readonly canRepeat: boolean;
  readonly canDouble: boolean;
  readonly canSpin: boolean;
  readonly fireBlazeEnabled: boolean;
  readonly pendingSpin: PendingSpin | null;
  readonly lastOutcome: SpinOutcome | null;
  readonly history: readonly SpinOutcome[];
  readonly statistics: GameStatistics;
  readonly tableMaxBet: number;
}
