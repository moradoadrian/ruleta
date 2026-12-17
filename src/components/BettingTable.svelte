<script lang="ts">
  import { onMount } from 'svelte';
  import { BET_CATALOG } from '../engine/betCatalog';
  import type { NumericPocket, PlacedBet, PocketNumber, SpinOutcome } from '../engine/types';
  import { getPocketColor } from '../engine/wheelLayout';
  import CasinoChip from './CasinoChip.svelte';

  interface Props {
    activeBets: readonly PlacedBet[];
    lastOutcome: SpinOutcome | null;
    disabled: boolean;
    removeMode: boolean;
    onPlaceBet: (spotId: string) => void;
    onRemoveBet: (spotId: string) => void;
  }

  let { activeBets, lastOutcome, disabled, removeMode, onPlaceBet, onRemoveBet }: Props = $props();

  let hoveredSpotId = $state<string | null>(null);
  let recentTouchSpotId = $state<string | null>(null);
  let orientation = $state<'horizontal' | 'vertical'>('horizontal');
  let touchFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

  onMount(() => {
    if (window.innerWidth <= 820) {
      orientation = 'vertical';
    }
    return () => {
      if (touchFeedbackTimer) clearTimeout(touchFeedbackTimer);
    };
  });

  function handlePointerEnter(e: PointerEvent, spotId: string): void {
    if (e.pointerType !== 'touch') {
      hoveredSpotId = spotId;
    }
  }

  function handlePointerLeave(e: PointerEvent): void {
    if (e.pointerType !== 'touch') {
      hoveredSpotId = null;
    }
  }

  // Horizontal layout: 3 rows x 12 cols (row 0 = 3..36, row 1 = 2..35, row 2 = 1..34)
  const HORIZ_ROWS: readonly (readonly NumericPocket[])[] = [
    [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
    [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
    [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34],
  ];

  // Vertical Live Studio layout (exact Playtech Live style): 12 rows x 3 cols (1,2,3 ... 34,35,36)
  const VERT_ROWS: readonly (readonly [NumericPocket, NumericPocket, NumericPocket])[] = Array.from(
    { length: 12 },
    (_, r) => {
      const base = r * 3 + 1;
      return [base as NumericPocket, (base + 1) as NumericPocket, (base + 2) as NumericPocket];
    },
  );

  interface InsideHotspot {
    readonly id: string;
    readonly leftPct: number;
    readonly topPct: number;
    readonly kind: 'straight' | 'split-h' | 'split-v' | 'street' | 'corner' | 'sixline';
  }

  function buildHorizontalHotspots(): InsideHotspot[] {
    const spots: InsideHotspot[] = [];

    // 1..36 straights
    for (let col = 0; col < 12; col += 1) {
      for (let row = 0; row < 3; row += 1) {
        const num = HORIZ_ROWS[row]![col]!;
        spots.push({
          id: `straight-${num}`,
          leftPct: ((col + 0.5) / 12) * 100,
          topPct: ((row + 0.5) / 3) * 100,
          kind: 'straight',
        });
      }
    }

    // Left edge adjacent to twin 00 (top) & 0 (bottom)
    spots.push(
      { id: 'split-00-3', leftPct: 0, topPct: (0.5 / 3) * 100, kind: 'split-v' },
      { id: 'street-00-2-3', leftPct: 0, topPct: (1 / 3) * 100, kind: 'corner' },
      { id: 'split-00-2', leftPct: 0, topPct: 41.5, kind: 'split-v' },
      { id: 'street-0-00-2', leftPct: 0, topPct: 50, kind: 'corner' },
      { id: 'split-0-2', leftPct: 0, topPct: 58.5, kind: 'split-v' },
      { id: 'street-0-1-2', leftPct: 0, topPct: (2 / 3) * 100, kind: 'corner' },
      { id: 'split-0-1', leftPct: 0, topPct: (2.5 / 3) * 100, kind: 'split-v' },
      { id: 'basket-0-00-1-2-3', leftPct: 0, topPct: 100, kind: 'sixline' },
    );

    // Vertical splits within each column
    for (let col = 0; col < 12; col += 1) {
      const base = col * 3 + 1;
      spots.push(
        { id: `split-${base + 1}-${base + 2}`, leftPct: ((col + 0.5) / 12) * 100, topPct: (1 / 3) * 100, kind: 'split-h' },
        { id: `split-${base}-${base + 1}`, leftPct: ((col + 0.5) / 12) * 100, topPct: (2 / 3) * 100, kind: 'split-h' },
      );
    }

    // Horizontal splits between adjacent columns
    for (let col = 0; col < 11; col += 1) {
      for (let row = 0; row < 3; row += 1) {
        const leftNum = HORIZ_ROWS[row]![col]!;
        const rightNum = HORIZ_ROWS[row]![col + 1]!;
        spots.push({
          id: `split-${leftNum}-${rightNum}`,
          leftPct: ((col + 1) / 12) * 100,
          topPct: ((row + 0.5) / 3) * 100,
          kind: 'split-v',
        });
      }
    }

    // Corners
    for (let col = 0; col < 11; col += 1) {
      const base = col * 3 + 1;
      spots.push(
        { id: `corner-${base + 1}-${base + 2}-${base + 4}-${base + 5}`, leftPct: ((col + 1) / 12) * 100, topPct: (1 / 3) * 100, kind: 'corner' },
        { id: `corner-${base}-${base + 1}-${base + 3}-${base + 4}`, leftPct: ((col + 1) / 12) * 100, topPct: (2 / 3) * 100, kind: 'corner' },
      );
    }

    // Streets & Six-Lines along bottom edge
    for (let col = 0; col < 12; col += 1) {
      const base = col * 3 + 1;
      spots.push({ id: `street-${base}-${base + 1}-${base + 2}`, leftPct: ((col + 0.5) / 12) * 100, topPct: 100, kind: 'street' });
    }
    for (let col = 0; col < 11; col += 1) {
      const base = col * 3 + 1;
      spots.push({ id: `sixline-${base}-${base + 5}`, leftPct: ((col + 1) / 12) * 100, topPct: 100, kind: 'sixline' });
    }

    return spots;
  }

  function buildVerticalHotspots(): InsideHotspot[] {
    const spots: InsideHotspot[] = [];

    // 1..36 straights
    for (let row = 0; row < 12; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const num = VERT_ROWS[row]![col]!;
        spots.push({
          id: `straight-${num}`,
          leftPct: ((col + 0.5) / 3) * 100,
          topPct: ((row + 0.5) / 12) * 100,
          kind: 'straight',
        });
      }
    }

    // Top edge adjacent to twin 0 (left) & 00 (right)
    spots.push(
      { id: 'basket-0-00-1-2-3', leftPct: 0, topPct: 0, kind: 'sixline' },
      { id: 'split-0-1', leftPct: (0.5 / 3) * 100, topPct: 0, kind: 'split-h' },
      { id: 'street-0-1-2', leftPct: (1 / 3) * 100, topPct: 0, kind: 'corner' },
      { id: 'split-0-2', leftPct: 41.5, topPct: 0, kind: 'split-h' },
      { id: 'street-0-00-2', leftPct: 50, topPct: 0, kind: 'corner' },
      { id: 'split-00-2', leftPct: 58.5, topPct: 0, kind: 'split-h' },
      { id: 'street-00-2-3', leftPct: (2 / 3) * 100, topPct: 0, kind: 'corner' },
      { id: 'split-00-3', leftPct: (2.5 / 3) * 100, topPct: 0, kind: 'split-h' },
    );

    // Same-row splits (e.g. 1/2, 2/3)
    for (let row = 0; row < 12; row += 1) {
      const base = row * 3 + 1;
      spots.push(
        { id: `split-${base}-${base + 1}`, leftPct: (1 / 3) * 100, topPct: ((row + 0.5) / 12) * 100, kind: 'split-v' },
        { id: `split-${base + 1}-${base + 2}`, leftPct: (2 / 3) * 100, topPct: ((row + 0.5) / 12) * 100, kind: 'split-v' },
      );
    }

    // Adjacent-row splits (e.g. 1/4, 2/5, 3/6)
    for (let row = 0; row < 11; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const topNum = VERT_ROWS[row]![col]!;
        const botNum = VERT_ROWS[row + 1]![col]!;
        spots.push({
          id: `split-${topNum}-${botNum}`,
          leftPct: ((col + 0.5) / 3) * 100,
          topPct: ((row + 1) / 12) * 100,
          kind: 'split-h',
        });
      }
    }

    // Corners
    for (let row = 0; row < 11; row += 1) {
      const base = row * 3 + 1;
      spots.push(
        { id: `corner-${base}-${base + 1}-${base + 3}-${base + 4}`, leftPct: (1 / 3) * 100, topPct: ((row + 1) / 12) * 100, kind: 'corner' },
        { id: `corner-${base + 1}-${base + 2}-${base + 4}-${base + 5}`, leftPct: (2 / 3) * 100, topPct: ((row + 1) / 12) * 100, kind: 'corner' },
      );
    }

    // Streets & Six-Lines along left border of vertical numbers
    for (let row = 0; row < 12; row += 1) {
      const base = row * 3 + 1;
      spots.push({ id: `street-${base}-${base + 1}-${base + 2}`, leftPct: 0, topPct: ((row + 0.5) / 12) * 100, kind: 'street' });
    }
    for (let row = 0; row < 11; row += 1) {
      const base = row * 3 + 1;
      spots.push({ id: `sixline-${base}-${base + 5}`, leftPct: 0, topPct: ((row + 1) / 12) * 100, kind: 'sixline' });
    }

    return spots;
  }

  const HORIZ_HOTSPOTS = buildHorizontalHotspots();
  const VERT_HOTSPOTS = buildVerticalHotspots();

  const betAmountMap = $derived.by(() => {
    const map = new Map<string, number>();
    for (const bet of activeBets) {
      map.set(bet.spotId, bet.amount);
    }
    return map;
  });

  const activePreviewId = $derived(hoveredSpotId ?? recentTouchSpotId);
  const hoveredSpot = $derived(activePreviewId ? (BET_CATALOG.get(activePreviewId) ?? null) : null);

  const highlightedNumbers = $derived.by(() => {
    const set = new Set<PocketNumber>();
    if (hoveredSpotId) {
      const spot = BET_CATALOG.get(hoveredSpotId);
      if (spot) {
        for (const n of spot.numbers) {
          set.add(n);
        }
      }
    }
    return set;
  });

  const winningSpotSet = $derived(new Set(lastOutcome?.winningSpotIds ?? []));
  const winningNumber = $derived(lastOutcome?.winningNumber ?? null);

  function flashTouchPreview(spotId: string): void {
    recentTouchSpotId = spotId;
    if (touchFeedbackTimer) clearTimeout(touchFeedbackTimer);
    touchFeedbackTimer = setTimeout(() => {
      recentTouchSpotId = null;
    }, 1100);
  }

  function handleSpotInteract(spotId: string): void {
    if (disabled) return;
    flashTouchPreview(spotId);
    if (removeMode) {
      if (betAmountMap.has(spotId)) {
        onRemoveBet(spotId);
      }
      return;
    }
    onPlaceBet(spotId);
  }

  function handleSpotContext(event: MouseEvent, spotId: string): void {
    event.preventDefault();
    if (disabled) return;
    if (betAmountMap.has(spotId)) {
      onRemoveBet(spotId);
    }
  }
</script>

<div class="table-enclosure" class:table-enclosure--remove={removeMode}>
  <!-- Preview + Layout Orientation Switcher -->
  <div class="felt-header">
    <div class="felt-preview">
      {#if hoveredSpot}
        <span class="preview-name">{hoveredSpot.label}</span>
        <span class="preview-sep">·</span>
        <span class="preview-payout">Paga {hoveredSpot.payoutMultiplier}:1</span>
        {#if betAmountMap.has(hoveredSpot.id)}
          <span class="preview-sep">·</span>
          <span class="preview-stake tabular">
            Apostado: ${betAmountMap.get(hoveredSpot.id)?.toLocaleString('es-ES')}
          </span>
        {/if}
      {:else if removeMode}
        <span class="preview-remove">Modo Retirar · Toca cualquier ficha para retirarla</span>
      {:else}
        <span class="preview-hint">
          Tapete Doble Cero (0 · 00) · Pleno, Caballo, Transversal, Cuadro, Línea Superior y Seisena
        </span>
      {/if}
    </div>

    <button
      type="button"
      class="layout-toggle"
      onclick={() => (orientation = orientation === 'horizontal' ? 'vertical' : 'horizontal')}
      title="Cambiar orientación del tapete"
    >
      {orientation === 'horizontal' ? '⇅ Vista Vertical' : '⇄ Vista Horizontal'}
    </button>
  </div>

  {#if orientation === 'horizontal'}
    <!-- HORIZONTAL DARK-GLASS DOUBLE-ZERO TABLE -->
    <div class="felt-scroll">
      <div class="glass-felt glass-felt--horiz">
        <div class="h-main-grid">
          <!-- Twin Beveled 00 (top) & 0 (bottom) + split-0-00 seam -->
          <div class="h-zeros-col">
            <button
              type="button"
              class="gcell gcell--zero gcell--zero-top"
              class:gcell--hl={highlightedNumbers.has('00')}
              class:gcell--win={winningNumber === '00'}
              {disabled}
              onpointerenter={(e) => handlePointerEnter(e, 'straight-00')}
              onpointerleave={handlePointerLeave}
              onclick={() => handleSpotInteract('straight-00')}
              oncontextmenu={(e) => handleSpotContext(e, 'straight-00')}
              aria-label="Pleno 00"
            >
              <span class="gnum gnum--green">00</span>
              {#if winningNumber === '00'}<span class="dolly"></span>{/if}
              {#if betAmountMap.has('straight-00')}
                <span class="placed-chip">
                  <CasinoChip value={betAmountMap.get('straight-00')!} size="sm" winning={winningSpotSet.has('straight-00')} />
                </span>
              {/if}
            </button>

            <button
              type="button"
              class="gcell gcell--zero gcell--zero-bot"
              class:gcell--hl={highlightedNumbers.has(0)}
              class:gcell--win={winningNumber === 0}
              {disabled}
              onpointerenter={(e) => handlePointerEnter(e, 'straight-0')}
              onpointerleave={handlePointerLeave}
              onclick={() => handleSpotInteract('straight-0')}
              oncontextmenu={(e) => handleSpotContext(e, 'straight-0')}
              aria-label="Pleno 0"
            >
              <span class="gnum gnum--green">0</span>
              {#if winningNumber === 0}<span class="dolly"></span>{/if}
              {#if betAmountMap.has('straight-0')}
                <span class="placed-chip">
                  <CasinoChip value={betAmountMap.get('straight-0')!} size="sm" winning={winningSpotSet.has('straight-0')} />
                </span>
              {/if}
            </button>

            <!-- Split 0 / 00 seam hotspot -->
            <button
              type="button"
              class="zero-split-hotspot zero-split-hotspot--h"
              class:hotspot--active={hoveredSpotId === 'split-0-00'}
              {disabled}
              aria-label="Caballo 0/00"
              onpointerenter={(e) => handlePointerEnter(e, 'split-0-00')}
              onpointerleave={handlePointerLeave}
              onclick={() => handleSpotInteract('split-0-00')}
              oncontextmenu={(e) => handleSpotContext(e, 'split-0-00')}
            >
              {#if betAmountMap.has('split-0-00')}
                <span class="placed-chip placed-chip--hotspot">
                  <CasinoChip value={betAmountMap.get('split-0-00')!} size="sm" winning={winningSpotSet.has('split-0-00')} />
                </span>
              {/if}
            </button>
          </div>

          <!-- 12x3 Numbers Matrix + Precision Inside Hotspots -->
          <div class="numbers-matrix">
            <div class="h-numbers-grid">
              {#each HORIZ_ROWS as row}
                {#each row as num}
                  {@const color = getPocketColor(num)}
                  <div
                    class="gcell gcell--num"
                    class:gcell--hl={highlightedNumbers.has(num)}
                    class:gcell--win={winningNumber === num}
                  >
                    <span class="gnum gnum--{color}">{num}</span>
                    {#if winningNumber === num}<span class="dolly"></span>{/if}
                  </div>
                {/each}
              {/each}
            </div>

            <div class="hotspots-layer">
              {#each HORIZ_HOTSPOTS as spot (spot.id)}
                {@const amount = betAmountMap.get(spot.id)}
                <button
                  type="button"
                  class="hotspot h-spot--{spot.kind}"
                  class:hotspot--active={hoveredSpotId === spot.id}
                  style:left="{spot.leftPct}%"
                  style:top="{spot.topPct}%"
                  {disabled}
                  aria-label={BET_CATALOG.get(spot.id)?.label ?? spot.id}
                  onpointerenter={(e) => handlePointerEnter(e, spot.id)}
                  onpointerleave={handlePointerLeave}
                  onclick={() => handleSpotInteract(spot.id)}
                  oncontextmenu={(e) => handleSpotContext(e, spot.id)}
                >
                  {#if amount !== undefined}
                    <span class="placed-chip placed-chip--hotspot">
                      <CasinoChip value={amount} size="sm" winning={winningSpotSet.has(spot.id)} />
                    </span>
                  {/if}
                </button>
              {/each}
            </div>
          </div>

          <!-- 2to1 Columns -->
          <div class="h-columns-stack">
            {#each [3, 2, 1] as colIdx}
              {@const spotId = `column-${colIdx}`}
              <button
                type="button"
                class="gcell gcell--outside"
                class:gcell--hl={hoveredSpotId === spotId}
                class:gcell--win-out={winningSpotSet.has(spotId)}
                {disabled}
                onpointerenter={(e) => handlePointerEnter(e, spotId)}
                onpointerleave={handlePointerLeave}
                onclick={() => handleSpotInteract(spotId)}
                oncontextmenu={(e) => handleSpotContext(e, spotId)}
                aria-label="Columna {colIdx} (2to1)"
              >
                <span class="out-label">2to1</span>
                {#if betAmountMap.has(spotId)}
                  <span class="placed-chip">
                    <CasinoChip value={betAmountMap.get(spotId)!} size="sm" winning={winningSpotSet.has(spotId)} />
                  </span>
                {/if}
              </button>
            {/each}
          </div>
        </div>

        <!-- Dozens -->
        <div class="h-outside-row h-outside-row--dozens">
          {#each [
            { id: 'dozen-1', label: '1-12' },
            { id: 'dozen-2', label: '13-24' },
            { id: 'dozen-3', label: '25-36' },
          ] as dozen}
            <button
              type="button"
              class="gcell gcell--outside"
              class:gcell--hl={hoveredSpotId === dozen.id}
              class:gcell--win-out={winningSpotSet.has(dozen.id)}
              {disabled}
              onpointerenter={(e) => handlePointerEnter(e, dozen.id)}
              onpointerleave={handlePointerLeave}
              onclick={() => handleSpotInteract(dozen.id)}
              oncontextmenu={(e) => handleSpotContext(e, dozen.id)}
            >
              <span class="out-label">{dozen.label}</span>
              {#if betAmountMap.has(dozen.id)}
                <span class="placed-chip">
                  <CasinoChip value={betAmountMap.get(dozen.id)!} size="sm" winning={winningSpotSet.has(dozen.id)} />
                </span>
              {/if}
            </button>
          {/each}
        </div>

        <!-- Even-Money Outside Bets -->
        <div class="h-outside-row h-outside-row--even">
          {#each [
            { id: 'low', label: '1-18', swatch: null },
            { id: 'even', label: 'PAR', swatch: null },
            { id: 'red', label: 'ROJO', swatch: 'red' },
            { id: 'black', label: 'NEGRO', swatch: 'black' },
            { id: 'odd', label: 'IMPAR', swatch: null },
            { id: 'high', label: '19-36', swatch: null },
          ] as outside}
            <button
              type="button"
              class="gcell gcell--outside"
              class:gcell--swatch-red={outside.swatch === 'red'}
              class:gcell--swatch-black={outside.swatch === 'black'}
              class:gcell--hl={hoveredSpotId === outside.id}
              class:gcell--win-out={winningSpotSet.has(outside.id)}
              {disabled}
              onpointerenter={(e) => handlePointerEnter(e, outside.id)}
              onpointerleave={handlePointerLeave}
              onclick={() => handleSpotInteract(outside.id)}
              oncontextmenu={(e) => handleSpotContext(e, outside.id)}
            >
              <span class="out-label">{outside.label}</span>
              {#if betAmountMap.has(outside.id)}
                <span class="placed-chip">
                  <CasinoChip value={betAmountMap.get(outside.id)!} size="sm" winning={winningSpotSet.has(outside.id)} />
                </span>
              {/if}
            </button>
          {/each}
        </div>
      </div>
    </div>
  {:else}
    <!-- VERTICAL LIVE STUDIO TABLE (EXACT PLAYTECH LIVE DOUBLE-ZERO STYLE) -->
    <div class="glass-felt glass-felt--vert">
      <div class="v-grid">
        <!-- Top-right twin peaked 0 | 00 header above 1-2-3 -->
        <div class="v-zeros-row">
          <button
            type="button"
            class="gcell gcell--zero v-zero-cap"
            class:gcell--hl={highlightedNumbers.has(0)}
            class:gcell--win={winningNumber === 0}
            {disabled}
            onmouseenter={() => (hoveredSpotId = 'straight-0')}
            onmouseleave={() => (hoveredSpotId = null)}
            onclick={() => handleSpotInteract('straight-0')}
            oncontextmenu={(e) => handleSpotContext(e, 'straight-0')}
            aria-label="Pleno 0"
          >
            <span class="gnum gnum--green">0</span>
            {#if winningNumber === 0}<span class="dolly"></span>{/if}
            {#if betAmountMap.has('straight-0')}
              <span class="placed-chip">
                <CasinoChip value={betAmountMap.get('straight-0')!} size="sm" winning={winningSpotSet.has('straight-0')} />
              </span>
            {/if}
          </button>

          <button
            type="button"
            class="gcell gcell--zero v-zero-cap"
            class:gcell--hl={highlightedNumbers.has('00')}
            class:gcell--win={winningNumber === '00'}
            {disabled}
            onmouseenter={() => (hoveredSpotId = 'straight-00')}
            onmouseleave={() => (hoveredSpotId = null)}
            onclick={() => handleSpotInteract('straight-00')}
            oncontextmenu={(e) => handleSpotContext(e, 'straight-00')}
            aria-label="Pleno 00"
          >
            <span class="gnum gnum--green">00</span>
            {#if winningNumber === '00'}<span class="dolly"></span>{/if}
            {#if betAmountMap.has('straight-00')}
              <span class="placed-chip">
                <CasinoChip value={betAmountMap.get('straight-00')!} size="sm" winning={winningSpotSet.has('straight-00')} />
              </span>
            {/if}
          </button>

          <!-- Vertical split 0 / 00 hotspot -->
          <button
            type="button"
            class="zero-split-hotspot zero-split-hotspot--v"
            class:hotspot--active={hoveredSpotId === 'split-0-00'}
            {disabled}
            aria-label="Caballo 0/00"
            onmouseenter={() => (hoveredSpotId = 'split-0-00')}
            onmouseleave={() => (hoveredSpotId = null)}
            onclick={() => handleSpotInteract('split-0-00')}
            oncontextmenu={(e) => handleSpotContext(e, 'split-0-00')}
          >
            {#if betAmountMap.has('split-0-00')}
              <span class="placed-chip placed-chip--hotspot">
                <CasinoChip value={betAmountMap.get('split-0-00')!} size="sm" winning={winningSpotSet.has('split-0-00')} />
              </span>
            {/if}
          </button>
        </div>

        <!-- Left Column 1: Even-Money Outside Bets (1-18, PAR, Red, Black, IMPAR, 19-36) -->
        <div class="v-outside-even">
          {#each [
            { id: 'low', label: '1-18', swatch: null },
            { id: 'even', label: 'PAR', swatch: null },
            { id: 'red', label: '', swatch: 'red' },
            { id: 'black', label: '', swatch: 'black' },
            { id: 'odd', label: 'IMPAR', swatch: null },
            { id: 'high', label: '19-36', swatch: null },
          ] as outside}
            <button
              type="button"
              class="gcell gcell--outside v-side-cell"
              class:gcell--swatch-red={outside.swatch === 'red'}
              class:gcell--swatch-black={outside.swatch === 'black'}
              class:gcell--hl={hoveredSpotId === outside.id}
              class:gcell--win-out={winningSpotSet.has(outside.id)}
              {disabled}
              aria-label={BET_CATALOG.get(outside.id)?.label ?? outside.id}
              onpointerenter={(e) => handlePointerEnter(e, outside.id)}
              onpointerleave={handlePointerLeave}
              onclick={() => handleSpotInteract(outside.id)}
              oncontextmenu={(e) => handleSpotContext(e, outside.id)}
            >
              {#if outside.label}
                <span class="v-rot-label">{outside.label}</span>
              {/if}
              {#if betAmountMap.has(outside.id)}
                <span class="placed-chip">
                  <CasinoChip value={betAmountMap.get(outside.id)!} size="sm" winning={winningSpotSet.has(outside.id)} />
                </span>
              {/if}
            </button>
          {/each}
        </div>

        <!-- Left Column 2: Dozens (1-12, 13-24, 25-36) -->
        <div class="v-outside-dozens">
          {#each [
            { id: 'dozen-1', label: '1-12' },
            { id: 'dozen-2', label: '13-24' },
            { id: 'dozen-3', label: '25-36' },
          ] as dozen}
            <button
              type="button"
              class="gcell gcell--outside v-side-cell"
              class:gcell--hl={hoveredSpotId === dozen.id}
              class:gcell--win-out={winningSpotSet.has(dozen.id)}
              {disabled}
              onpointerenter={(e) => handlePointerEnter(e, dozen.id)}
              onpointerleave={handlePointerLeave}
              onclick={() => handleSpotInteract(dozen.id)}
              oncontextmenu={(e) => handleSpotContext(e, dozen.id)}
            >
              <span class="v-rot-label">{dozen.label}</span>
              {#if betAmountMap.has(dozen.id)}
                <span class="placed-chip">
                  <CasinoChip value={betAmountMap.get(dozen.id)!} size="sm" winning={winningSpotSet.has(dozen.id)} />
                </span>
              {/if}
            </button>
          {/each}
        </div>

        <!-- Right 3x12 Numbers Matrix + Hotspots -->
        <div class="numbers-matrix v-numbers-wrap">
          <div class="v-numbers-grid">
            {#each VERT_ROWS as row}
              {#each row as num}
                {@const color = getPocketColor(num)}
                <div
                  class="gcell gcell--num v-num-cell"
                  class:gcell--hl={highlightedNumbers.has(num)}
                  class:gcell--win={winningNumber === num}
                >
                  <span class="gnum gnum--{color}">{num}</span>
                  {#if winningNumber === num}<span class="dolly"></span>{/if}
                </div>
              {/each}
            {/each}
          </div>

          <div class="hotspots-layer">
            {#each VERT_HOTSPOTS as spot (spot.id)}
              {@const amount = betAmountMap.get(spot.id)}
              <button
                type="button"
                class="hotspot v-spot--{spot.kind}"
                class:hotspot--active={hoveredSpotId === spot.id}
                style:left="{spot.leftPct}%"
                style:top="{spot.topPct}%"
                {disabled}
                aria-label={BET_CATALOG.get(spot.id)?.label ?? spot.id}
                onmouseenter={() => (hoveredSpotId = spot.id)}
                onmouseleave={() => (hoveredSpotId = null)}
                onclick={() => handleSpotInteract(spot.id)}
                oncontextmenu={(e) => handleSpotContext(e, spot.id)}
              >
                {#if amount !== undefined}
                  <span class="placed-chip placed-chip--hotspot">
                    <CasinoChip value={amount} size="sm" winning={winningSpotSet.has(spot.id)} />
                  </span>
                {/if}
              </button>
            {/each}
          </div>
        </div>

        <!-- Bottom 2to1 Columns -->
        <div class="v-columns-row">
          {#each [1, 2, 3] as colIdx}
            {@const spotId = `column-${colIdx}`}
            <button
              type="button"
              class="gcell gcell--outside v-col-cell"
              class:gcell--hl={hoveredSpotId === spotId}
              class:gcell--win-out={winningSpotSet.has(spotId)}
              {disabled}
              onmouseenter={() => (hoveredSpotId = spotId)}
              onmouseleave={() => (hoveredSpotId = null)}
              onclick={() => handleSpotInteract(spotId)}
              oncontextmenu={(e) => handleSpotContext(e, spotId)}
            >
              <span class="out-label">2to1</span>
              {#if betAmountMap.has(spotId)}
                <span class="placed-chip">
                  <CasinoChip value={betAmountMap.get(spotId)!} size="sm" winning={winningSpotSet.has(spotId)} />
                </span>
              {/if}
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .table-enclosure {
    position: relative;
    width: 100%;
    border-radius: var(--radius-lg);
    background: linear-gradient(180deg, rgba(16, 12, 16, 0.94) 0%, rgba(7, 6, 9, 0.98) 100%);
    padding: 12px 14px 16px;
    border: 1px solid rgba(255, 206, 112, 0.24);
    box-shadow:
      0 18px 50px rgba(0, 0, 0, 0.78),
      inset 0 1px 0 rgba(255, 255, 255, 0.08);
    touch-action: manipulation;
  }

  .table-enclosure--remove {
    border-color: rgba(248, 113, 113, 0.78);
  }

  .felt-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;
    height: 28px;
    padding: 0 2px;
  }

  .felt-preview {
    display: flex;
    align-items: center;
    flex-wrap: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
    gap: 7px;
    font-size: 12px;
    line-height: 1.2;
  }

  .preview-name {
    font-family: var(--font-display);
    color: var(--gold-bright);
    font-weight: 700;
    letter-spacing: 0.05em;
  }

  .preview-payout {
    color: #ffffff;
    font-weight: 600;
  }

  .preview-stake {
    color: #4ade80;
    font-weight: 700;
  }

  .preview-sep {
    color: rgba(255, 255, 255, 0.35);
  }

  .preview-hint {
    color: var(--text-muted);
    font-size: 11.5px;
  }

  .preview-remove {
    color: #fca5a5;
    font-weight: 600;
    font-size: 12px;
  }

  .layout-toggle {
    flex-shrink: 0;
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid rgba(255, 210, 120, 0.3);
    background: rgba(255, 255, 255, 0.05);
    color: var(--text-ivory);
    font-size: 11px;
    font-weight: 600;
    transition: background-color 0.15s ease, border-color 0.15s ease;
  }

  .layout-toggle:hover {
    background: rgba(255, 206, 112, 0.16);
    border-color: var(--gold-main);
  }

  .felt-scroll {
    width: 100%;
    overflow-x: auto;
    padding-bottom: 2px;
  }

  /* Dark Obsidian Glass Surface (Playtech Live aesthetic) */
  .glass-felt {
    border-radius: 12px;
    background:
      radial-gradient(ellipse at 50% 0%, rgba(160, 26, 16, 0.16) 0%, rgba(8, 8, 12, 0.96) 65%);
    border: 1px solid rgba(215, 228, 245, 0.18);
    padding: 14px;
    box-shadow: inset 0 0 38px rgba(0, 0, 0, 0.65);
  }

  .glass-felt--horiz {
    min-width: 610px;
  }

  .glass-felt--vert {
    max-width: 390px;
    margin: 0 auto;
    padding: 12px 10px;
  }

  /* Shared Glass Cells */
  .gcell {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(206, 222, 240, 0.32);
    background: rgba(12, 13, 18, 0.78);
    padding: 0;
    transition: background-color 0.12s ease, box-shadow 0.12s ease;
  }

  .gcell--zero {
    background: rgba(8, 36, 20, 0.52);
  }

  .gcell--outside {
    background: rgba(10, 11, 16, 0.85);
  }

  .gcell--outside:hover:not(:disabled),
  .gcell--zero:hover:not(:disabled) {
    background: rgba(255, 210, 110, 0.16);
  }

  .gcell--swatch-red {
    background: linear-gradient(145deg, #a61414 0%, #6f0909 100%);
  }

  .gcell--swatch-black {
    background: linear-gradient(145deg, #161820 0%, #07080b 100%);
  }

  .gcell--hl {
    background: rgba(255, 202, 84, 0.24) !important;
    box-shadow: inset 0 0 16px rgba(255, 196, 68, 0.42);
  }

  .gcell--win {
    background: rgba(255, 198, 62, 0.3) !important;
    box-shadow:
      inset 0 0 0 2px #ffe28a,
      inset 0 0 22px rgba(255, 190, 48, 0.65);
    animation: pulseGold 1.1s ease-in-out infinite;
  }

  .gcell--win-out {
    background: rgba(255, 198, 62, 0.22) !important;
    box-shadow: inset 0 0 0 1.5px #ffe28a;
  }

  /* Vibrant High-Contrast Typography matching Playtech Live */
  .gnum {
    font-family: var(--font-sans);
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.02em;
    pointer-events: none;
    line-height: 1;
  }

  .gnum--red {
    color: #ff3021;
    text-shadow: 0 0 12px rgba(255, 48, 33, 0.35);
  }

  .gnum--black {
    color: #ffffff;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.8);
  }

  .gnum--green {
    color: #24d164;
    text-shadow: 0 0 12px rgba(36, 209, 100, 0.4);
  }

  .out-label {
    font-family: var(--font-sans);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #f3f6fb;
    pointer-events: none;
  }

  /* HORIZONTAL GRID */
  .h-main-grid {
    display: grid;
    grid-template-columns: 56px 1fr 50px;
  }

  .h-zeros-col {
    position: relative;
    display: grid;
    grid-template-rows: 1fr 1fr;
    height: 174px;
  }

  .gcell--zero-top {
    border-radius: 16px 0 0 0;
    border-right: none;
  }

  .gcell--zero-bot {
    border-radius: 0 0 0 16px;
    border-right: none;
    border-top: none;
  }

  .h-numbers-grid {
    display: grid;
    grid-template-columns: repeat(12, 1fr);
    grid-template-rows: repeat(3, 58px);
  }

  .h-columns-stack {
    display: grid;
    grid-template-rows: repeat(3, 58px);
  }

  .h-outside-row {
    display: grid;
    margin-left: 56px;
    margin-right: 50px;
  }

  .h-outside-row--dozens {
    grid-template-columns: repeat(3, 1fr);
    margin-top: 8px;
  }

  .h-outside-row--even {
    grid-template-columns: repeat(6, 1fr);
  }

  .h-outside-row .gcell--outside {
    height: 44px;
  }

  /* VERTICAL LIVE STUDIO GRID (Exact screenshot layout) */
  .v-grid {
    display: grid;
    grid-template-columns: 38px 38px 1fr;
    grid-template-rows: 42px auto 38px;
  }

  .v-zeros-row {
    position: relative;
    grid-column: 3;
    grid-row: 1;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .v-zero-cap {
    clip-path: polygon(0 28%, 50% 0, 100% 28%, 100% 100%, 0 100%);
    padding-top: 6px;
  }

  .v-outside-even {
    grid-column: 1;
    grid-row: 2;
    display: grid;
    grid-template-rows: repeat(6, 1fr);
  }

  .v-outside-dozens {
    grid-column: 2;
    grid-row: 2;
    display: grid;
    grid-template-rows: repeat(3, 1fr);
  }

  .v-side-cell {
    min-height: 54px;
  }

  .v-rot-label {
    writing-mode: vertical-rl;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #f3f6fb;
    pointer-events: none;
  }

  .v-numbers-wrap {
    grid-column: 3;
    grid-row: 2;
  }

  .v-numbers-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(12, 38px);
  }

  .v-columns-row {
    grid-column: 3;
    grid-row: 3;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
  }

  .v-col-cell {
    height: 38px;
  }

  /* HOTSPOTS OVERLAY */
  .numbers-matrix {
    position: relative;
  }

  .hotspots-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .hotspot,
  .zero-split-hotspot {
    position: absolute;
    transform: translate(-50%, -50%);
    background: transparent;
    border: none;
    padding: 0;
    pointer-events: auto;
    border-radius: 4px;
  }

  .zero-split-hotspot--h {
    left: 50%;
    top: 50%;
    width: 78%;
    height: 14px;
    z-index: 6;
  }

  .zero-split-hotspot--v {
    left: 50%;
    top: 55%;
    width: 16px;
    height: 70%;
    z-index: 6;
  }

  /* Horizontal hotspot proportions */
  .h-spot--straight { width: 6.2%; height: 24%; z-index: 2; }
  .h-spot--split-h { width: 5.4%; height: 11%; z-index: 4; }
  .h-spot--split-v { width: 2.6%; height: 20%; z-index: 4; }
  .h-spot--street { width: 5.4%; height: 12%; z-index: 5; }
  .h-spot--corner, .h-spot--sixline { width: 2.9%; height: 13%; z-index: 7; border-radius: 50%; }

  /* Vertical hotspot proportions (tuned for accurate thumb tapping on phones) */
  .v-spot--straight { width: 25%; height: 6.4%; z-index: 2; }
  .v-spot--split-h { width: 18%; height: 2.1%; z-index: 4; }
  .v-spot--split-v { width: 8.5%; height: 4.8%; z-index: 4; }
  .v-spot--street { width: 11%; height: 4.8%; z-index: 5; }
  .v-spot--corner, .v-spot--sixline { width: 11%; height: 2.4%; z-index: 7; border-radius: 50%; }

  .hotspot--active:not(.h-spot--straight):not(.v-spot--straight)::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: 11px;
    height: 11px;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: #ffe07d;
    box-shadow: 0 0 12px #ffbe3b;
    pointer-events: none;
  }

  .placed-chip {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    z-index: 12;
    pointer-events: none;
    animation: chipDrop 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .placed-chip--hotspot {
    z-index: 14;
  }

  .dolly {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: radial-gradient(circle at 30% 30%, #ffffff, #ffe07d 52%, #b57712 100%);
    border: 1px solid #ffffff;
    box-shadow: 0 0 12px rgba(255, 214, 92, 1);
    z-index: 11;
    pointer-events: none;
  }

  @media (max-width: 768px) {
    .table-enclosure {
      padding: 8px 8px 10px;
    }

    .glass-felt--vert {
      max-width: 100%;
      padding: 8px 6px;
    }

    .v-numbers-grid {
      grid-template-rows: repeat(12, 36px);
    }

    .v-side-cell {
      min-height: 48px;
    }

    .gnum {
      font-size: 17px;
    }

    .preview-hint {
      font-size: 11px;
    }
  }
</style>
