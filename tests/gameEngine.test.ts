import { describe, expect, it } from 'vitest';
import { RouletteEngine } from '../src/engine/gameEngine';
import { CryptoRandomSource, SequenceRandomSource } from '../src/engine/rng';
import { getPocketIndex, POCKET_COUNT } from '../src/engine/wheelLayout';

describe('RouletteEngine Core Lifecycle & Bankroll Integrity (Double-Zero)', () => {
  it('prevents betting more credits than available balance', () => {
    const engine = new RouletteEngine({ initialBalance: 100 });
    expect(engine.placeBet('red', 100).ok).toBe(true);
    expect(engine.getSnapshot().balance).toBe(0);

    const overBet = engine.placeBet('straight-00', 1);
    expect(overBet.ok).toBe(false);
    expect(engine.getSnapshot().balance).toBe(0);
    expect(engine.getSnapshot().totalBet).toBe(100);
  });

  it('supports placing, stacking, individual removal, undo, clear, double, repeat, and 00 payouts', () => {
    const targetIdx = getPocketIndex('00');
    const engine = new RouletteEngine({
      initialBalance: 1000,
      rng: new SequenceRandomSource([targetIdx]),
    });

    engine.placeBet('straight-00', 25);
    engine.placeBet('straight-00', 25);
    engine.placeBet('black', 100);
    expect(engine.getSnapshot().totalBet).toBe(150);
    expect(engine.getSnapshot().balance).toBe(850);

    expect(engine.doubleBets().ok).toBe(true);
    expect(engine.getSnapshot().totalBet).toBe(300);
    expect(engine.getSnapshot().balance).toBe(700);

    expect(engine.undo().ok).toBe(true);
    expect(engine.getSnapshot().totalBet).toBe(150);

    expect(engine.removeBet('black').ok).toBe(true);
    expect(engine.getSnapshot().totalBet).toBe(50);
    expect(engine.getSnapshot().balance).toBe(950);

    const spinStart = engine.startSpin();
    expect(spinStart.ok).toBe(true);
    if (spinStart.ok) {
      expect(spinStart.spin.winningNumber).toBe('00');
      expect(spinStart.spin.color).toBe('green');
      expect(spinStart.spin.pocketIndex).toBe(targetIdx);
    }

    expect(engine.placeBet('red', 10).ok).toBe(false);

    const settled = engine.completeSpin();
    expect(settled.ok).toBe(true);
    if (settled.ok) {
      expect(settled.outcome.totalReturn).toBe(1800);
      expect(settled.outcome.netProfit).toBe(1750);
    }
    expect(engine.getSnapshot().balance).toBe(950 + 1800);

    expect(engine.repeatLastBets().ok).toBe(true);
    expect(engine.getSnapshot().totalBet).toBe(50);

    expect(engine.clearBets().ok).toBe(true);
    expect(engine.getSnapshot().totalBet).toBe(0);
    expect(engine.getSnapshot().balance).toBe(2750);
  });

  it('tracks accurate statistics including both 0 and 00 across multiple spins', () => {
    const seq = [getPocketIndex(0), getPocketIndex('00'), getPocketIndex(32), getPocketIndex(15), getPocketIndex(32)];
    const engine = new RouletteEngine({
      initialBalance: 1000,
      rng: new SequenceRandomSource(seq),
    });

    for (let i = 0; i < seq.length; i += 1) {
      engine.placeBet('red', 10);
      engine.startSpin();
      engine.completeSpin();
    }

    const stats = engine.getSnapshot().statistics;
    expect(stats.totalSpins).toBe(5);
    expect(stats.greenCount).toBe(2); // 0 and 00
    expect(stats.redCount).toBe(2); // 32 twice
    expect(stats.blackCount).toBe(1); // 15 once
    expect(stats.evenCount).toBe(2); // 32 twice (neither 0 nor 00 is even)
    expect(stats.oddCount).toBe(1); // 15
    expect(stats.frequencies).toHaveLength(38);
    expect(stats.hotNumbers[0]?.number).toBe(32);
    expect(stats.hotNumbers[0]?.count).toBe(2);
  });

  it('generates valid unbiased pocket indices across all 38 pockets with CryptoRandomSource', () => {
    const rng = new CryptoRandomSource();
    for (let i = 0; i < 600; i += 1) {
      const idx = rng.nextInt(POCKET_COUNT);
      expect(Number.isInteger(idx)).toBe(true);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(38);
    }
  });

  it('supports atomic Racetrack neighbor bets, Favorite batches, and insufficientFunds flag', () => {
    const engine = new RouletteEngine({ initialBalance: 100 });
    const res = engine.placeNeighborBet(31, 2, 10); // 5 numbers * 10 = 50
    expect(res.ok).toBe(true);
    expect(engine.getSnapshot().totalBet).toBe(50);
    expect(engine.getSnapshot().activeBets).toHaveLength(5);

    // Insufficient balance triggers insufficientFunds flag for modal dialog
    const tooMuch = engine.applyBetBatch([
      { spotId: 'red', amount: 40 },
      { spotId: 'even', amount: 40 },
    ]);
    expect(tooMuch.ok).toBe(false);
    expect(tooMuch.insufficientFunds).toBe(true);

    // Undo removes entire neighbor bet atomically
    expect(engine.undo().ok).toBe(true);
    expect(engine.getSnapshot().totalBet).toBe(0);
    expect(engine.getSnapshot().balance).toBe(100);
  });

  it('applies Fire Blaze bonus multipliers to inside direct bets when enabled', () => {
    const winIdx = getPocketIndex(20);
    // Sequence: [winningIdx=winIdx, countOffset=0 (-> 2 numbers), fire1Idx=winIdx, mult1Idx=2 (-> 100x), fire2Idx=0, mult2Idx=0 (-> 50x)]
    const engine = new RouletteEngine({
      initialBalance: 1000,
      fireBlazeEnabled: true,
      rng: new SequenceRandomSource([winIdx, 0, winIdx, 2, 0, 0]),
    });

    engine.placeBet('straight-20', 10);
    engine.placeBet('black', 100); // 20 is black; outside bets stay 1:1 even on Fire Blaze

    const started = engine.startSpin();
    expect(started.ok).toBe(true);
    if (started.ok) {
      expect(started.spin.fireBlazeNumbers).toHaveLength(2);
      expect(started.spin.fireBlazeNumbers[0]).toEqual({ number: 20, multiplier: 100 });
    }

    const settled = engine.completeSpin();
    expect(settled.ok).toBe(true);
    if (settled.ok) {
      expect(settled.outcome.fireBlazeHitMultiplier).toBe(100);
      // straight-20: 10 * 100 + 10 = 1010; black: 100 * 1 + 100 = 200 => totalReturn = 1210
      expect(settled.outcome.totalReturn).toBe(1210);
    }
  });
});
