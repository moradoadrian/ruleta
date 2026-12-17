import type { BetSpot, BetType, NumericPocket, PocketNumber } from './types';
import { BLACK_NUMBERS, RED_NUMBERS } from './wheelLayout';

export const PAYOUT_MULTIPLIERS: Readonly<Record<BetType, number>> = {
  straight: 35,
  split: 17,
  street: 11,
  corner: 8,
  basket: 6,
  sixLine: 5,
  dozen: 2,
  column: 2,
  red: 1,
  black: 1,
  even: 1,
  odd: 1,
  low: 1,
  high: 1,
} as const;

export const BET_TYPE_LABELS: Readonly<Record<BetType, string>> = {
  straight: 'Pleno',
  split: 'Caballo',
  street: 'Transversal',
  corner: 'Cuadro',
  basket: 'Línea Superior (5)',
  sixLine: 'Seisena',
  dozen: 'Docena',
  column: 'Columna',
  red: 'Rojo',
  black: 'Negro',
  even: 'Par',
  odd: 'Impar',
  low: 'Falta (1-18)',
  high: 'Pasa (19-36)',
} as const;

function sortNumbers(nums: readonly NumericPocket[]): readonly NumericPocket[] {
  return [...nums].sort((a, b) => a - b);
}

function buildCatalog(): readonly BetSpot[] {
  const spots: BetSpot[] = [];

  // 1. Straight Up (Pleno) — 0, 00, 1..36 (38 spots, 35:1)
  spots.push(
    {
      id: 'straight-0',
      type: 'straight',
      category: 'inside',
      label: 'Pleno 0',
      shortLabel: '0',
      numbers: [0],
      payoutMultiplier: PAYOUT_MULTIPLIERS.straight,
    },
    {
      id: 'straight-00',
      type: 'straight',
      category: 'inside',
      label: 'Pleno 00',
      shortLabel: '00',
      numbers: ['00'],
      payoutMultiplier: PAYOUT_MULTIPLIERS.straight,
    },
  );

  for (let n = 1; n <= 36; n += 1) {
    const num = n as NumericPocket;
    spots.push({
      id: `straight-${num}`,
      type: 'straight',
      category: 'inside',
      label: `Pleno ${num}`,
      shortLabel: `${num}`,
      numbers: [num],
      payoutMultiplier: PAYOUT_MULTIPLIERS.straight,
    });
  }

  // 2. Splits (Caballo) — 17:1
  // Double-Zero splits: 0/00, 0/1, 0/2, 00/2, 00/3
  const zeroSplits: { id: string; label: string; shortLabel: string; numbers: readonly PocketNumber[] }[] = [
    { id: 'split-0-00', label: 'Caballo 0/00', shortLabel: '0/00', numbers: [0, '00'] },
    { id: 'split-0-1', label: 'Caballo 0/1', shortLabel: '0/1', numbers: [0, 1] },
    { id: 'split-0-2', label: 'Caballo 0/2', shortLabel: '0/2', numbers: [0, 2] },
    { id: 'split-00-2', label: 'Caballo 00/2', shortLabel: '00/2', numbers: ['00', 2] },
    { id: 'split-00-3', label: 'Caballo 00/3', shortLabel: '00/3', numbers: ['00', 3] },
  ];
  for (const s of zeroSplits) {
    spots.push({
      id: s.id,
      type: 'split',
      category: 'inside',
      label: s.label,
      shortLabel: s.shortLabel,
      numbers: s.numbers,
      payoutMultiplier: PAYOUT_MULTIPLIERS.split,
    });
  }

  // Splits within each of the 12 3-number streets (e.g. 1/2, 2/3)
  for (let col = 0; col < 12; col += 1) {
    const base = col * 3 + 1;
    const pairs: [NumericPocket, NumericPocket][] = [
      [base as NumericPocket, (base + 1) as NumericPocket],
      [(base + 1) as NumericPocket, (base + 2) as NumericPocket],
    ];
    for (const [a, b] of pairs) {
      spots.push({
        id: `split-${a}-${b}`,
        type: 'split',
        category: 'inside',
        label: `Caballo ${a}/${b}`,
        shortLabel: `${a}/${b}`,
        numbers: [a, b],
        payoutMultiplier: PAYOUT_MULTIPLIERS.split,
      });
    }
  }

  // Splits between adjacent streets (e.g. 1/4, 2/5, 3/6)
  for (let col = 0; col < 11; col += 1) {
    for (let rowOffset = 1; rowOffset <= 3; rowOffset += 1) {
      const left = (col * 3 + rowOffset) as NumericPocket;
      const right = ((col + 1) * 3 + rowOffset) as NumericPocket;
      spots.push({
        id: `split-${left}-${right}`,
        type: 'split',
        category: 'inside',
        label: `Caballo ${left}/${right}`,
        shortLabel: `${left}/${right}`,
        numbers: [left, right],
        payoutMultiplier: PAYOUT_MULTIPLIERS.split,
      });
    }
  }

  // 3. Streets (Transversal) — 11:1
  // Official Double-Zero trios: 0/1/2, 0/00/2, 00/2/3
  const trios: { id: string; label: string; shortLabel: string; numbers: readonly PocketNumber[] }[] = [
    { id: 'street-0-1-2', label: 'Transversal 0/1/2', shortLabel: '0/1/2', numbers: [0, 1, 2] },
    { id: 'street-0-00-2', label: 'Transversal 0/00/2', shortLabel: '0/00/2', numbers: [0, '00', 2] },
    { id: 'street-00-2-3', label: 'Transversal 00/2/3', shortLabel: '00/2/3', numbers: ['00', 2, 3] },
  ];
  for (const t of trios) {
    spots.push({
      id: t.id,
      type: 'street',
      category: 'inside',
      label: t.label,
      shortLabel: t.shortLabel,
      numbers: t.numbers,
      payoutMultiplier: PAYOUT_MULTIPLIERS.street,
    });
  }

  // 12 standard 3-number streets (1-2-3 .. 34-35-36)
  for (let col = 0; col < 12; col += 1) {
    const a = (col * 3 + 1) as NumericPocket;
    const b = (col * 3 + 2) as NumericPocket;
    const c = (col * 3 + 3) as NumericPocket;
    spots.push({
      id: `street-${a}-${b}-${c}`,
      type: 'street',
      category: 'inside',
      label: `Transversal ${a}-${c}`,
      shortLabel: `${a}-${c}`,
      numbers: [a, b, c],
      payoutMultiplier: PAYOUT_MULTIPLIERS.street,
    });
  }

  // 4. Corners (Cuadro) — 8:1 (22 standard 4-number corners)
  for (let col = 0; col < 11; col += 1) {
    const base = col * 3 + 1;
    const quads: [NumericPocket, NumericPocket, NumericPocket, NumericPocket][] = [
      [
        base as NumericPocket,
        (base + 1) as NumericPocket,
        (base + 3) as NumericPocket,
        (base + 4) as NumericPocket,
      ],
      [
        (base + 1) as NumericPocket,
        (base + 2) as NumericPocket,
        (base + 4) as NumericPocket,
        (base + 5) as NumericPocket,
      ],
    ];
    for (const nums of quads) {
      const sorted = sortNumbers(nums);
      spots.push({
        id: `corner-${sorted.join('-')}`,
        type: 'corner',
        category: 'inside',
        label: `Cuadro ${sorted.join('/')}`,
        shortLabel: `${sorted[0]}-${sorted[3]}`,
        numbers: sorted,
        payoutMultiplier: PAYOUT_MULTIPLIERS.corner,
      });
    }
  }

  // 5. Top Line / Basket (0, 00, 1, 2, 3) — 6:1
  spots.push({
    id: 'basket-0-00-1-2-3',
    type: 'basket',
    category: 'inside',
    label: 'Línea Superior 0/00/1/2/3',
    shortLabel: '0-00-3',
    numbers: [0, '00', 1, 2, 3],
    payoutMultiplier: PAYOUT_MULTIPLIERS.basket,
  });

  // 6. Six-Lines (Seisena) — 5:1 (11 combinations)
  for (let col = 0; col < 11; col += 1) {
    const start = col * 3 + 1;
    const nums: NumericPocket[] = [];
    for (let offset = 0; offset < 6; offset += 1) {
      nums.push((start + offset) as NumericPocket);
    }
    const end = start + 5;
    spots.push({
      id: `sixline-${start}-${end}`,
      type: 'sixLine',
      category: 'inside',
      label: `Seisena ${start}-${end}`,
      shortLabel: `${start}-${end}`,
      numbers: nums,
      payoutMultiplier: PAYOUT_MULTIPLIERS.sixLine,
    });
  }

  // 7. Dozens (Docenas) — 2:1
  const dozenDefs: { id: string; label: string; shortLabel: string; start: number; end: number }[] = [
    { id: 'dozen-1', label: '1ª Docena (1-12)', shortLabel: '1-12', start: 1, end: 12 },
    { id: 'dozen-2', label: '2ª Docena (13-24)', shortLabel: '13-24', start: 13, end: 24 },
    { id: 'dozen-3', label: '3ª Docena (25-36)', shortLabel: '25-36', start: 25, end: 36 },
  ];
  for (const def of dozenDefs) {
    const nums: NumericPocket[] = [];
    for (let n = def.start; n <= def.end; n += 1) {
      nums.push(n as NumericPocket);
    }
    spots.push({
      id: def.id,
      type: 'dozen',
      category: 'outside',
      label: def.label,
      shortLabel: def.shortLabel,
      numbers: nums,
      payoutMultiplier: PAYOUT_MULTIPLIERS.dozen,
    });
  }

  // 8. Columns (Columnas) — 2:1
  for (let colIdx = 1; colIdx <= 3; colIdx += 1) {
    const nums: NumericPocket[] = [];
    for (let k = 0; k < 12; k += 1) {
      nums.push((k * 3 + colIdx) as NumericPocket);
    }
    spots.push({
      id: `column-${colIdx}`,
      type: 'column',
      category: 'outside',
      label: `Columna ${colIdx} (2to1)`,
      shortLabel: `2to1`,
      numbers: nums,
      payoutMultiplier: PAYOUT_MULTIPLIERS.column,
    });
  }

  // 9. Even-money Outside Bets (1:1) — lose on both 0 and 00
  const allNonZero: NumericPocket[] = [];
  for (let n = 1; n <= 36; n += 1) {
    allNonZero.push(n as NumericPocket);
  }

  spots.push(
    {
      id: 'low',
      type: 'low',
      category: 'outside',
      label: 'Falta (1-18)',
      shortLabel: '1-18',
      numbers: allNonZero.filter((n) => n <= 18),
      payoutMultiplier: PAYOUT_MULTIPLIERS.low,
    },
    {
      id: 'even',
      type: 'even',
      category: 'outside',
      label: 'Par',
      shortLabel: 'PAR',
      numbers: allNonZero.filter((n) => n % 2 === 0),
      payoutMultiplier: PAYOUT_MULTIPLIERS.even,
    },
    {
      id: 'red',
      type: 'red',
      category: 'outside',
      label: 'Rojo',
      shortLabel: 'ROJO',
      numbers: sortNumbers([...RED_NUMBERS] as NumericPocket[]),
      payoutMultiplier: PAYOUT_MULTIPLIERS.red,
    },
    {
      id: 'black',
      type: 'black',
      category: 'outside',
      label: 'Negro',
      shortLabel: 'NEGRO',
      numbers: sortNumbers([...BLACK_NUMBERS] as NumericPocket[]),
      payoutMultiplier: PAYOUT_MULTIPLIERS.black,
    },
    {
      id: 'odd',
      type: 'odd',
      category: 'outside',
      label: 'Impar',
      shortLabel: 'IMPAR',
      numbers: allNonZero.filter((n) => n % 2 === 1),
      payoutMultiplier: PAYOUT_MULTIPLIERS.odd,
    },
    {
      id: 'high',
      type: 'high',
      category: 'outside',
      label: 'Pasa (19-36)',
      shortLabel: '19-36',
      numbers: allNonZero.filter((n) => n >= 19),
      payoutMultiplier: PAYOUT_MULTIPLIERS.high,
    },
  );

  return spots;
}

export const ALL_BET_SPOTS: readonly BetSpot[] = buildCatalog();

export const BET_CATALOG: ReadonlyMap<string, BetSpot> = new Map(
  ALL_BET_SPOTS.map((spot) => [spot.id, spot]),
);

export function getBetSpot(spotId: string): BetSpot {
  const spot = BET_CATALOG.get(spotId);
  if (!spot) {
    throw new Error(`Unknown bet spot: ${spotId}`);
  }
  return spot;
}

export function isValidBetSpot(spotId: string): boolean {
  return BET_CATALOG.has(spotId);
}
