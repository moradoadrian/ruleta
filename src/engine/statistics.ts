import type { GameStatistics, NumberFrequency, PocketNumber, SpinOutcome } from './types';
import {
  getNumberColumn,
  getNumberDozen,
  getPocketColor,
  isEvenNumber,
  isHighNumber,
  isLowNumber,
  isOddNumber,
  ORDERED_POCKETS,
} from './wheelLayout';

function pct(count: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((count / total) * 1000) / 10;
}

export function computeStatistics(history: readonly SpinOutcome[]): GameStatistics {
  const totalSpins = history.length;
  let redCount = 0;
  let blackCount = 0;
  let greenCount = 0;
  let zeroCount = 0;
  let doubleZeroCount = 0;
  let evenCount = 0;
  let oddCount = 0;
  let lowCount = 0;
  let highCount = 0;
  const dozenCounts: [number, number, number] = [0, 0, 0];
  const columnCounts: [number, number, number] = [0, 0, 0];
  const countMap = new Map<PocketNumber, number>(ORDERED_POCKETS.map((p) => [p, 0]));

  for (const outcome of history) {
    const n = outcome.winningNumber;
    countMap.set(n, (countMap.get(n) ?? 0) + 1);

    if (outcome.color === 'red') redCount += 1;
    else if (outcome.color === 'black') blackCount += 1;
    else {
      greenCount += 1;
      if (n === 0) zeroCount += 1;
      else doubleZeroCount += 1;
    }

    if (isEvenNumber(n)) evenCount += 1;
    if (isOddNumber(n)) oddCount += 1;
    if (isLowNumber(n)) lowCount += 1;
    if (isHighNumber(n)) highCount += 1;

    const dozen = getNumberDozen(n);
    if (dozen === 1) dozenCounts[0] += 1;
    else if (dozen === 2) dozenCounts[1] += 1;
    else if (dozen === 3) dozenCounts[2] += 1;

    const col = getNumberColumn(n);
    if (col === 1) columnCounts[0] += 1;
    else if (col === 2) columnCounts[1] += 1;
    else if (col === 3) columnCounts[2] += 1;
  }

  const frequencies: NumberFrequency[] = ORDERED_POCKETS.map((pocket) => {
    const count = countMap.get(pocket) ?? 0;
    return {
      number: pocket,
      color: getPocketColor(pocket),
      count,
      percentage: pct(count, totalSpins),
    };
  });

  const hotNumbers =
    totalSpins === 0
      ? []
      : [...frequencies]
          .filter((f) => f.count > 0)
          .sort((a, b) => b.count - a.count)
          .slice(0, 6);

  const coldNumbers =
    totalSpins === 0
      ? []
      : [...frequencies]
          .sort((a, b) => a.count - b.count)
          .slice(0, 5);

  return {
    totalSpins,
    redCount,
    blackCount,
    greenCount,
    zeroCount,
    doubleZeroCount,
    redPct: pct(redCount, totalSpins),
    blackPct: pct(blackCount, totalSpins),
    greenPct: pct(greenCount, totalSpins),
    zeroPct: pct(zeroCount, totalSpins),
    doubleZeroPct: pct(doubleZeroCount, totalSpins),
    evenCount,
    oddCount,
    evenPct: pct(evenCount, totalSpins),
    oddPct: pct(oddCount, totalSpins),
    lowCount,
    highCount,
    lowPct: pct(lowCount, totalSpins),
    highPct: pct(highCount, totalSpins),
    dozenCounts,
    dozenPcts: [
      pct(dozenCounts[0], totalSpins),
      pct(dozenCounts[1], totalSpins),
      pct(dozenCounts[2], totalSpins),
    ],
    columnCounts,
    columnPcts: [
      pct(columnCounts[0], totalSpins),
      pct(columnCounts[1], totalSpins),
      pct(columnCounts[2], totalSpins),
    ],
    frequencies,
    hotNumbers,
    coldNumbers,
  };
}
