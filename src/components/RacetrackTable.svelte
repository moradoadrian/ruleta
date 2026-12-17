<script lang="ts">
  import type { FireBlazeNumber, PlacedBet, PocketNumber, SpinOutcome } from '../engine/types';
  import { getPocketColor, getWheelNeighbors } from '../engine/wheelLayout';
  import CasinoChip from './CasinoChip.svelte';

  interface Props {
    activeBets: readonly PlacedBet[];
    lastOutcome: SpinOutcome | null;
    fireBlazeNumbers: readonly FireBlazeNumber[];
    disabled: boolean;
    onPlaceNeighbors: (center: PocketNumber, radius: number) => void;
  }

  let { activeBets, lastOutcome, fireBlazeNumbers, disabled, onPlaceNeighbors }: Props = $props();

  let neighborRadius = $state(2);
  let hoveredPocket = $state<PocketNumber | null>(null);

  // Exact clockwise 38-pocket American Double-Zero oval track
  const TOP_CAP: readonly PocketNumber[] = [2, 0, 28];
  const LEFT_COL: readonly PocketNumber[] = [14, 35, 23, 4, 16, 33, 21, 6, 18, 31, 19, 8, 12, 29, 25, 10];
  const RIGHT_COL: readonly PocketNumber[] = [9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13];
  const BOTTOM_CAP: readonly PocketNumber[] = [27, '00', 1];

  const betAmountMap = $derived.by(() => {
    const map = new Map<string, number>();
    for (const bet of activeBets) {
      map.set(bet.spotId, bet.amount);
    }
    return map;
  });

  const fireSet = $derived(new Set(fireBlazeNumbers.map((f) => f.number)));
  const winningNumber = $derived(lastOutcome?.winningNumber ?? null);

  const highlightedSet = $derived.by(() => {
    if (hoveredPocket === null) return new Set<PocketNumber>();
    return new Set(getWheelNeighbors(hoveredPocket, neighborRadius));
  });

  function stepRadius(delta: number): void {
    neighborRadius = Math.max(0, Math.min(5, neighborRadius + delta));
  }

  function handleEnter(e: PointerEvent, pocket: PocketNumber): void {
    if (e.pointerType !== 'touch') hoveredPocket = pocket;
  }

  function handleLeave(e: PointerEvent): void {
    if (e.pointerType !== 'touch') hoveredPocket = null;
  }
</script>

<div class="racetrack-wrap">
  <!-- Neighbor radius selector (- [2] +) matching Playtech Live -->
  <div class="neighbor-control" aria-label="Selector de vecinos">
    <button
      type="button"
      class="n-btn"
      disabled={disabled || neighborRadius >= 5}
      onclick={() => stepRadius(1)}
      aria-label="Aumentar vecinos"
    >
      +
    </button>
    <div class="n-readout tabular">
      <strong>{neighborRadius}</strong>
      <span>VEC</span>
    </div>
    <button
      type="button"
      class="n-btn"
      disabled={disabled || neighborRadius <= 0}
      onclick={() => stepRadius(-1)}
      aria-label="Reducir vecinos"
    >
      −
    </button>
  </div>

  <!-- Authentic 38-Pocket Oval Racetrack -->
  <div class="oval-track">
    <!-- Top Curved Cap: 2 | 0 | 28 -->
    <div class="oval-cap oval-cap--top">
      {#each TOP_CAP as pocket}
        {@const color = getPocketColor(pocket)}
        {@const spotId = `straight-${pocket}`}
        <button
          type="button"
          class="rt-cell rt-cell--{color}"
          class:rt-cell--hl={highlightedSet.has(pocket)}
          class:rt-cell--fire={fireSet.has(pocket)}
          class:rt-cell--win={winningNumber === pocket}
          {disabled}
          onpointerenter={(e) => handleEnter(e, pocket)}
          onpointerleave={handleLeave}
          onclick={() => onPlaceNeighbors(pocket, neighborRadius)}
          aria-label="Vecinos de {pocket}"
        >
          <span class="rt-num">{pocket}</span>
          {#if betAmountMap.has(spotId)}
            <span class="rt-chip"><CasinoChip value={betAmountMap.get(spotId)!} size="sm" /></span>
          {/if}
        </button>
      {/each}
    </div>

    <!-- Middle Left & Right Columns with Center Arena Info -->
    <div class="oval-middle">
      <div class="oval-col">
        {#each LEFT_COL as pocket}
          {@const color = getPocketColor(pocket)}
          {@const spotId = `straight-${pocket}`}
          <button
            type="button"
            class="rt-cell rt-cell--{color}"
            class:rt-cell--hl={highlightedSet.has(pocket)}
            class:rt-cell--fire={fireSet.has(pocket)}
            class:rt-cell--win={winningNumber === pocket}
            {disabled}
            onpointerenter={(e) => handleEnter(e, pocket)}
            onpointerleave={handleLeave}
            onclick={() => onPlaceNeighbors(pocket, neighborRadius)}
            aria-label="Vecinos de {pocket}"
          >
            <span class="rt-num">{pocket}</span>
            {#if betAmountMap.has(spotId)}
              <span class="rt-chip"><CasinoChip value={betAmountMap.get(spotId)!} size="sm" /></span>
            {/if}
          </button>
        {/each}
      </div>

      <div class="oval-center">
        <span class="oval-title">HIPÓDROMO</span>
        <span class="oval-sub">
          {neighborRadius === 0 ? '1 ficha' : `${neighborRadius * 2 + 1} fichas`}
        </span>
        <span class="oval-hint">Toca un número para apostar a sus vecinos reales del cilindro</span>
      </div>

      <div class="oval-col">
        {#each RIGHT_COL as pocket}
          {@const color = getPocketColor(pocket)}
          {@const spotId = `straight-${pocket}`}
          <button
            type="button"
            class="rt-cell rt-cell--{color}"
            class:rt-cell--hl={highlightedSet.has(pocket)}
            class:rt-cell--fire={fireSet.has(pocket)}
            class:rt-cell--win={winningNumber === pocket}
            {disabled}
            onpointerenter={(e) => handleEnter(e, pocket)}
            onpointerleave={handleLeave}
            onclick={() => onPlaceNeighbors(pocket, neighborRadius)}
            aria-label="Vecinos de {pocket}"
          >
            <span class="rt-num">{pocket}</span>
            {#if betAmountMap.has(spotId)}
              <span class="rt-chip"><CasinoChip value={betAmountMap.get(spotId)!} size="sm" /></span>
            {/if}
          </button>
        {/each}
      </div>
    </div>

    <!-- Bottom Curved Cap: 27 | 00 | 1 -->
    <div class="oval-cap oval-cap--bot">
      {#each BOTTOM_CAP as pocket}
        {@const color = getPocketColor(pocket)}
        {@const spotId = `straight-${pocket}`}
        <button
          type="button"
          class="rt-cell rt-cell--{color}"
          class:rt-cell--hl={highlightedSet.has(pocket)}
          class:rt-cell--fire={fireSet.has(pocket)}
          class:rt-cell--win={winningNumber === pocket}
          {disabled}
          onpointerenter={(e) => handleEnter(e, pocket)}
          onpointerleave={handleLeave}
          onclick={() => onPlaceNeighbors(pocket, neighborRadius)}
          aria-label="Vecinos de {pocket}"
        >
          <span class="rt-num">{pocket}</span>
          {#if betAmountMap.has(spotId)}
            <span class="rt-chip"><CasinoChip value={betAmountMap.get(spotId)!} size="sm" /></span>
          {/if}
        </button>
      {/each}
    </div>
  </div>
</div>

<style>
  .racetrack-wrap {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 8px 6px;
    border-radius: 12px;
    background: radial-gradient(ellipse at 50% 0%, rgba(160, 26, 16, 0.16) 0%, rgba(8, 8, 12, 0.96) 65%);
    border: 1px solid rgba(215, 228, 245, 0.18);
  }

  .neighbor-control {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 8px 5px;
    border-radius: 999px;
    background: rgba(15, 13, 20, 0.9);
    border: 1px solid rgba(255, 210, 120, 0.28);
  }

  .n-btn {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: 1px solid rgba(255, 255, 255, 0.35);
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
    font-size: 16px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .n-btn:hover:not(:disabled) {
    background: rgba(255, 204, 102, 0.25);
    border-color: var(--gold-bright);
  }

  .n-btn:disabled {
    opacity: 0.32;
  }

  .n-readout {
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1;
  }

  .n-readout strong {
    font-size: 18px;
    color: var(--gold-bright);
  }

  .n-readout span {
    font-size: 8px;
    letter-spacing: 0.12em;
    color: var(--text-muted);
    margin-top: 2px;
  }

  .oval-track {
    flex: 1;
    max-width: 280px;
    border-radius: 90px;
    overflow: hidden;
    border: 1.5px solid rgba(210, 224, 240, 0.42);
    background: rgba(8, 9, 14, 0.9);
    box-shadow: inset 0 0 28px rgba(0, 0, 0, 0.72);
  }

  .oval-cap {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    height: 36px;
  }

  .oval-middle {
    display: grid;
    grid-template-columns: 58px 1fr 58px;
  }

  .oval-col {
    display: grid;
    grid-template-rows: repeat(16, 25px);
  }

  .oval-center {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 12px 10px;
    gap: 6px;
    border-left: 1px solid rgba(210, 224, 240, 0.2);
    border-right: 1px solid rgba(210, 224, 240, 0.2);
    background: radial-gradient(circle, rgba(255, 192, 62, 0.06) 0%, transparent 72%);
  }

  .oval-title {
    font-family: var(--font-display);
    font-size: 11px;
    letter-spacing: 0.14em;
    color: var(--gold-bright);
  }

  .oval-sub {
    padding: 3px 9px;
    border-radius: 999px;
    background: rgba(255, 198, 62, 0.16);
    border: 1px solid var(--gold-dim);
    font-size: 11px;
    font-weight: 700;
    color: #ffffff;
  }

  .oval-hint {
    font-size: 10px;
    line-height: 1.4;
    color: var(--text-muted);
  }

  .rt-cell {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0.5px solid rgba(206, 222, 240, 0.26);
    background: rgba(14, 15, 22, 0.85);
    padding: 0;
    transition: background-color 0.12s ease, box-shadow 0.12s ease;
  }

  .rt-cell--red .rt-num { color: #ff3626; }
  .rt-cell--black .rt-num { color: #ffffff; }
  .rt-cell--green { background: rgba(12, 72, 36, 0.55); }
  .rt-cell--green .rt-num { color: #24d164; }

  .rt-num {
    font-size: 13px;
    font-weight: 800;
    pointer-events: none;
  }

  .rt-cell--hl {
    background: rgba(255, 204, 82, 0.34) !important;
    box-shadow: inset 0 0 12px rgba(255, 198, 62, 0.65);
  }

  .rt-cell--fire {
    box-shadow: inset 0 0 0 1.5px #ff7b1a, inset 0 0 12px rgba(255, 118, 24, 0.55);
  }

  .rt-cell--win {
    box-shadow: inset 0 0 0 2px #ffe84d, 0 0 12px rgba(255, 232, 77, 0.8);
    background: rgba(255, 224, 72, 0.25) !important;
  }

  .rt-chip {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%) scale(0.8);
    pointer-events: none;
    z-index: 4;
  }
</style>
