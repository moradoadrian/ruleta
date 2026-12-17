import { isValidBetSpot } from './betCatalog';
import { settleRound } from './payoutCalculator';
import { CryptoRandomSource, drawRandomPocketIndex, type RandomSource } from './rng';
import { computeStatistics } from './statistics';
import {
  CHIP_DENOMINATIONS,
  type ActionResult,
  type ChipDenomination,
  type EngineSnapshot,
  type GamePhase,
  type PendingSpin,
  type PlacedBet,
  type SpinOutcome,
} from './types';
import { getPocketByIndex, getPocketColor } from './wheelLayout';

export interface EngineOptions {
  readonly initialBalance?: number;
  readonly tableMaxBet?: number;
  readonly rng?: RandomSource;
  readonly maxHistory?: number;
}

type EngineListener = (snapshot: EngineSnapshot) => void;

interface UndoState {
  readonly bets: ReadonlyMap<string, number>;
  readonly balance: number;
}

export class RouletteEngine {
  private balance: number;
  private readonly initialBalance: number;
  private readonly tableMaxBet: number;
  private readonly maxHistory: number;
  private readonly rng: RandomSource;

  private phase: GamePhase = 'betting';
  private selectedChip: ChipDenomination = 25;
  private bets = new Map<string, number>();
  private lastRoundBets: PlacedBet[] = [];
  private undoStack: UndoState[] = [];
  private pendingSpin: PendingSpin | null = null;
  private lastOutcome: SpinOutcome | null = null;
  private history: SpinOutcome[] = [];
  private spinCounter = 0;

  private readonly listeners = new Set<EngineListener>();

  constructor(options: EngineOptions = {}) {
    this.initialBalance = options.initialBalance ?? 5000;
    this.balance = this.initialBalance;
    this.tableMaxBet = options.tableMaxBet ?? 50000;
    this.maxHistory = options.maxHistory ?? 200;
    this.rng = options.rng ?? new CryptoRandomSource();
  }

  subscribe(listener: EngineListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private pushUndo(): void {
    this.undoStack.push({
      bets: new Map(this.bets),
      balance: this.balance,
    });
    if (this.undoStack.length > 50) {
      this.undoStack.shift();
    }
  }

  private getTotalBet(): number {
    let total = 0;
    for (const amount of this.bets.values()) {
      total += amount;
    }
    return total;
  }

  private ensureBettingPhase(): boolean {
    if (this.phase === 'spinning') return false;
    if (this.phase === 'payout') {
      this.phase = 'betting';
    }
    return true;
  }

  getSnapshot(): EngineSnapshot {
    const activeBets: PlacedBet[] = [];
    for (const [spotId, amount] of this.bets.entries()) {
      activeBets.push({ spotId, amount });
    }
    const totalBet = this.getTotalBet();
    const repeatCost = this.lastRoundBets.reduce((sum, b) => sum + b.amount, 0);

    return {
      phase: this.phase,
      balance: this.balance,
      selectedChip: this.selectedChip,
      activeBets,
      totalBet,
      canUndo: this.phase !== 'spinning' && this.undoStack.length > 0,
      canRepeat:
        this.phase !== 'spinning' &&
        this.lastRoundBets.length > 0 &&
        this.bets.size === 0 &&
        repeatCost <= this.balance &&
        repeatCost <= this.tableMaxBet,
      canDouble:
        this.phase !== 'spinning' &&
        totalBet > 0 &&
        totalBet <= this.balance &&
        totalBet * 2 <= this.tableMaxBet,
      canSpin: this.phase !== 'spinning' && totalBet > 0,
      pendingSpin: this.pendingSpin,
      lastOutcome: this.lastOutcome,
      history: this.history,
      statistics: computeStatistics(this.history),
      tableMaxBet: this.tableMaxBet,
    };
  }

  selectChip(denomination: ChipDenomination): ActionResult {
    if (!CHIP_DENOMINATIONS.includes(denomination)) {
      return { ok: false, error: 'Denominación de ficha inválida.' };
    }
    this.selectedChip = denomination;
    this.emit();
    return { ok: true };
  }

  placeBet(spotId: string, amount: number = this.selectedChip): ActionResult {
    if (!this.ensureBettingPhase()) {
      return { ok: false, error: 'No se pueden modificar apuestas durante el giro.' };
    }
    if (!isValidBetSpot(spotId)) {
      return { ok: false, error: 'Posición de apuesta inválida.' };
    }
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
      return { ok: false, error: 'El monto de apuesta debe ser un entero positivo.' };
    }
    if (amount > this.balance) {
      return { ok: false, error: 'Saldo insuficiente para esta ficha.' };
    }
    if (this.getTotalBet() + amount > this.tableMaxBet) {
      return {
        ok: false,
        error: `Límite máximo de mesa alcanzado (${this.tableMaxBet.toLocaleString('es-ES')}).`,
      };
    }

    this.pushUndo();
    this.balance -= amount;
    this.bets.set(spotId, (this.bets.get(spotId) ?? 0) + amount);
    this.emit();
    return { ok: true };
  }

  removeBet(spotId: string, amount?: number): ActionResult {
    if (!this.ensureBettingPhase()) {
      return { ok: false, error: 'No se pueden modificar apuestas durante el giro.' };
    }
    const existing = this.bets.get(spotId);
    if (!existing) {
      return { ok: false, error: 'No hay apuesta en esta posición.' };
    }

    const toRemove = amount === undefined ? existing : Math.min(existing, amount);
    if (!Number.isInteger(toRemove) || toRemove <= 0) {
      return { ok: false, error: 'Cantidad a retirar inválida.' };
    }

    this.pushUndo();
    const remaining = existing - toRemove;
    if (remaining <= 0) {
      this.bets.delete(spotId);
    } else {
      this.bets.set(spotId, remaining);
    }
    this.balance += toRemove;
    this.emit();
    return { ok: true };
  }

  undo(): ActionResult {
    if (!this.ensureBettingPhase()) {
      return { ok: false, error: 'No se puede deshacer durante el giro.' };
    }
    const prev = this.undoStack.pop();
    if (!prev) {
      return { ok: false, error: 'No hay acciones para deshacer.' };
    }
    this.bets = new Map(prev.bets);
    this.balance = prev.balance;
    this.emit();
    return { ok: true };
  }

  clearBets(): ActionResult {
    if (!this.ensureBettingPhase()) {
      return { ok: false, error: 'No se pueden limpiar apuestas durante el giro.' };
    }
    if (this.bets.size === 0) {
      return { ok: false, error: 'No hay apuestas activas en la mesa.' };
    }

    this.pushUndo();
    this.balance += this.getTotalBet();
    this.bets.clear();
    this.emit();
    return { ok: true };
  }

  repeatLastBets(): ActionResult {
    if (!this.ensureBettingPhase()) {
      return { ok: false, error: 'No se puede repetir apuesta durante el giro.' };
    }
    if (this.lastRoundBets.length === 0) {
      return { ok: false, error: 'No existe una apuesta anterior para repetir.' };
    }

    const currentRefund = this.getTotalBet();
    const repeatCost = this.lastRoundBets.reduce((sum, b) => sum + b.amount, 0);
    if (repeatCost > this.balance + currentRefund) {
      return { ok: false, error: 'Saldo insuficiente para repetir la apuesta anterior.' };
    }
    if (repeatCost > this.tableMaxBet) {
      return { ok: false, error: 'La apuesta anterior excede el límite de mesa.' };
    }

    this.pushUndo();
    this.balance += currentRefund;
    this.bets.clear();
    for (const bet of this.lastRoundBets) {
      this.bets.set(bet.spotId, bet.amount);
    }
    this.balance -= repeatCost;
    this.emit();
    return { ok: true };
  }

  doubleBets(): ActionResult {
    if (!this.ensureBettingPhase()) {
      return { ok: false, error: 'No se puede duplicar durante el giro.' };
    }
    const currentTotal = this.getTotalBet();
    if (currentTotal === 0) {
      return { ok: false, error: 'Coloca al menos una apuesta antes de duplicar.' };
    }
    if (currentTotal > this.balance) {
      return { ok: false, error: 'Saldo insuficiente para duplicar las apuestas.' };
    }
    if (currentTotal * 2 > this.tableMaxBet) {
      return { ok: false, error: 'Duplicar excedería el límite máximo de mesa.' };
    }

    this.pushUndo();
    for (const [spotId, amount] of this.bets.entries()) {
      this.bets.set(spotId, amount * 2);
    }
    this.balance -= currentTotal;
    this.emit();
    return { ok: true };
  }

  /**
   * Determines the winning pocket immediately via the independent CSPRNG,
   * locking bets before the visual animation begins.
   */
  startSpin(): { ok: true; spin: PendingSpin } | { ok: false; error: string } {
    if (this.phase === 'spinning') {
      return { ok: false, error: 'La ruleta ya está girando.' };
    }
    const totalStake = this.getTotalBet();
    if (totalStake <= 0) {
      return { ok: false, error: 'Coloca al menos una ficha en la mesa para girar.' };
    }

    const activeBets: PlacedBet[] = [];
    for (const [spotId, amount] of this.bets.entries()) {
      activeBets.push({ spotId, amount });
    }
    this.lastRoundBets = activeBets;
    this.undoStack = [];

    const pocketIndex = drawRandomPocketIndex(this.rng);
    const winningNumber = getPocketByIndex(pocketIndex);
    const color = getPocketColor(winningNumber);
    this.spinCounter += 1;

    const pending: PendingSpin = {
      spinId: this.spinCounter,
      winningNumber,
      color,
      pocketIndex,
      totalStake,
    };

    this.pendingSpin = pending;
    this.phase = 'spinning';
    this.emit();

    return { ok: true, spin: pending };
  }

  /**
   * Called once the wheel/ball animation settles in the predetermined pocket.
   * Credits payouts, updates history & statistics, and transitions to payout phase.
   */
  completeSpin(): { ok: true; outcome: SpinOutcome } | { ok: false; error: string } {
    if (this.phase !== 'spinning' || !this.pendingSpin) {
      return { ok: false, error: 'No hay un giro activo por completar.' };
    }

    const activeBets: PlacedBet[] = [];
    for (const [spotId, amount] of this.bets.entries()) {
      activeBets.push({ spotId, amount });
    }

    const settlement = settleRound(activeBets, this.pendingSpin.winningNumber);
    this.balance += settlement.totalReturn;

    const outcome: SpinOutcome = {
      spinId: this.pendingSpin.spinId,
      timestamp: Date.now(),
      winningNumber: this.pendingSpin.winningNumber,
      color: this.pendingSpin.color,
      pocketIndex: this.pendingSpin.pocketIndex,
      totalStake: settlement.totalStake,
      totalReturn: settlement.totalReturn,
      netProfit: settlement.netProfit,
      settlements: settlement.settlements,
      winningSpotIds: settlement.winningSpotIds,
    };

    this.history = [outcome, ...this.history].slice(0, this.maxHistory);
    this.lastOutcome = outcome;
    this.pendingSpin = null;
    this.bets.clear();
    this.undoStack = [];
    this.phase = 'payout';
    this.emit();

    return { ok: true, outcome };
  }

  /**
   * Replenishes virtual credits (demo/entertainment credits only).
   */
  refillCredits(amount: number = this.initialBalance): ActionResult {
    if (this.phase === 'spinning') {
      return { ok: false, error: 'Espera a que finalice el giro.' };
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      return { ok: false, error: 'Cantidad de recarga inválida.' };
    }
    this.balance += amount;
    this.emit();
    return { ok: true };
  }
}
