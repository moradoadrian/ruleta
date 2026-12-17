<script lang="ts">
  import { CHIP_DENOMINATIONS, type ChipDenomination } from '../engine/types';
  import CasinoChip from './CasinoChip.svelte';

  interface Props {
    balance: number;
    totalBet: number;
    lastWin: number;
    selectedChip: ChipDenomination;
    isSpinning: boolean;
    canUndo: boolean;
    canRepeat: boolean;
    canDouble: boolean;
    canSpin: boolean;
    hasBets: boolean;
    removeMode: boolean;
    onSelectChip: (chip: ChipDenomination) => void;
    onUndo: () => void;
    onClear: () => void;
    onRepeat: () => void;
    onDouble: () => void;
    onToggleRemoveMode: () => void;
    onSpin: () => void;
    onRefill: () => void;
  }

  let {
    balance,
    totalBet,
    lastWin,
    selectedChip,
    isSpinning,
    canUndo,
    canRepeat,
    canDouble,
    canSpin,
    hasBets,
    removeMode,
    onSelectChip,
    onUndo,
    onClear,
    onRepeat,
    onDouble,
    onToggleRemoveMode,
    onSpin,
    onRefill,
  }: Props = $props();

  const needsRefill = $derived(!isSpinning && balance < 50 && totalBet === 0);
</script>

<div class="control-deck">
  <!-- Bankroll & Telemetry -->
  <div class="bankroll-panel">
    <div class="metric">
      <span class="metric-label">SALDO</span>
      <div class="metric-row">
        <span class="metric-value metric-value--balance tabular">
          ${balance.toLocaleString('es-ES')}
        </span>
        {#if needsRefill}
          <button type="button" class="refill-btn" onclick={onRefill} title="Recargar créditos virtuales">
            +$5.000
          </button>
        {/if}
      </div>
    </div>

    <div class="metric-divider"></div>

    <div class="metric">
      <span class="metric-label">APUESTA</span>
      <span class="metric-value tabular">${totalBet.toLocaleString('es-ES')}</span>
    </div>

    <div class="metric-divider"></div>

    <div class="metric">
      <span class="metric-label">PREMIO</span>
      <span class="metric-value metric-value--win tabular">
        {lastWin > 0 ? `+$${lastWin.toLocaleString('es-ES')}` : '$0'}
      </span>
    </div>
  </div>

  <!-- Chip Rack -->
  <div class="chip-rack" role="radiogroup" aria-label="Denominaciones de fichas">
    {#each CHIP_DENOMINATIONS as denom}
      <CasinoChip
        value={denom}
        size="md"
        interactive={true}
        selected={selectedChip === denom && !removeMode}
        disabled={isSpinning || denom > balance}
        onclick={() => onSelectChip(denom)}
      />
    {/each}
  </div>

  <!-- Circular Studio Action Controls + Fiery Gold Spin CTA -->
  <div class="action-bar">
    <div class="action-group">
      <button
        type="button"
        class="action-btn"
        disabled={!canUndo}
        onclick={onUndo}
        title="Deshacer última acción (Z)"
      >
        ↶ Deshacer
      </button>
      <button
        type="button"
        class="action-btn"
        class:action-btn--danger-active={removeMode}
        disabled={isSpinning || !hasBets}
        onclick={onToggleRemoveMode}
        title="Retirar apuestas individuales"
      >
        {removeMode ? '✕ Retirando' : '✕ Retirar'}
      </button>
      <button
        type="button"
        class="action-btn"
        disabled={isSpinning || !hasBets}
        onclick={onClear}
        title="Limpiar toda la mesa"
      >
        Limpiar
      </button>
      <button
        type="button"
        class="action-btn"
        disabled={!canRepeat}
        onclick={onRepeat}
        title="Repetir apuesta anterior"
      >
        ↻ Repetir
      </button>
      <button
        type="button"
        class="action-btn"
        disabled={!canDouble}
        onclick={onDouble}
        title="Duplicar apuestas activas"
      >
        ×2
      </button>
    </div>

    <button
      type="button"
      class="spin-btn"
      class:spin-btn--ready={canSpin && !isSpinning}
      class:spin-btn--spinning={isSpinning}
      disabled={!canSpin}
      onclick={onSpin}
    >
      <span class="spin-btn__label">
        {#if isSpinning}
          GIRANDO…
        {:else}
          GIRAR RULETA
        {/if}
      </span>
      {#if canSpin && !isSpinning}
        <span class="spin-btn__sheen" aria-hidden="true"></span>
      {/if}
    </button>
  </div>
</div>

<style>
  .control-deck {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 16px;
    padding: 13px 18px;
    border-radius: var(--radius-lg);
    background: linear-gradient(180deg, rgba(20, 14, 22, 0.95) 0%, rgba(9, 7, 11, 0.99) 100%);
    border: 1px solid rgba(255, 204, 102, 0.28);
    box-shadow: var(--shadow-luxury);
  }

  .bankroll-panel {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 8px 14px;
    border-radius: var(--radius-md);
    background: rgba(5, 4, 8, 0.72);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  .metric {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .metric-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .metric-label {
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: var(--text-muted);
  }

  .metric-value {
    font-size: 17px;
    font-weight: 800;
    color: #ffffff;
    line-height: 1.1;
  }

  .metric-value--balance {
    color: var(--gold-bright);
  }

  .metric-value--win {
    color: #4ade80;
  }

  .metric-divider {
    width: 1px;
    height: 30px;
    background: rgba(255, 255, 255, 0.1);
  }

  .refill-btn {
    padding: 3px 9px;
    border-radius: 999px;
    border: 1px solid var(--gold-main);
    background: rgba(255, 198, 62, 0.2);
    color: var(--gold-bright);
    font-size: 11px;
    font-weight: 700;
  }

  .refill-btn:hover {
    background: rgba(255, 198, 62, 0.36);
  }

  .chip-rack {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 4px 6px;
  }

  .action-bar {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .action-group {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .action-btn {
    padding: 9px 11px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.05);
    color: #f8f6f2;
    font-size: 11.5px;
    font-weight: 600;
    transition:
      background-color 0.15s ease,
      border-color 0.15s ease,
      transform 0.14s ease,
      opacity 0.15s ease;
  }

  .action-btn:hover:not(:disabled) {
    background: rgba(255, 206, 102, 0.18);
    border-color: var(--gold-main);
    transform: translateY(-1px);
  }

  .action-btn:disabled {
    opacity: 0.34;
  }

  .action-btn--danger-active {
    background: rgba(214, 36, 24, 0.38);
    border-color: #f87171;
    color: #fecaca;
  }

  .spin-btn {
    position: relative;
    overflow: hidden;
    min-width: 162px;
    padding: 13px 22px;
    border-radius: 999px;
    border: 1px solid #ffe8a3;
    background: linear-gradient(135deg, #ffe284 0%, #f09d26 52%, #c93714 100%);
    color: #160902;
    font-family: var(--font-display);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.12em;
    box-shadow:
      0 8px 26px rgba(218, 62, 18, 0.42),
      inset 0 1px 1px rgba(255, 255, 255, 0.6);
    transition:
      transform 0.16s ease,
      filter 0.16s ease,
      opacity 0.16s ease;
  }

  .spin-btn__label {
    position: relative;
    z-index: 2;
  }

  .spin-btn__sheen {
    position: absolute;
    top: 0;
    left: 0;
    width: 42%;
    height: 100%;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.55), transparent);
    animation: sheenSweep 2.6s ease-in-out infinite;
    z-index: 1;
  }

  .spin-btn:hover:not(:disabled) {
    transform: translateY(-2px) scale(1.02);
    filter: brightness(1.08);
  }

  .spin-btn:active:not(:disabled) {
    transform: translateY(0) scale(0.99);
  }

  .spin-btn:disabled {
    opacity: 0.4;
    filter: grayscale(0.45);
    box-shadow: none;
  }

  .spin-btn--spinning {
    opacity: 0.88 !important;
    filter: none !important;
  }

  @media (max-width: 1240px) {
    .control-deck {
      grid-template-columns: 1fr;
      gap: 14px;
    }

    .bankroll-panel {
      justify-content: space-around;
    }

    .action-bar {
      justify-content: space-between;
      flex-wrap: wrap;
    }
  }

  @media (max-width: 768px) {
    .control-deck {
      padding: 8px 10px;
      gap: 8px;
      border-radius: 14px;
      backdrop-filter: blur(12px);
    }

    .bankroll-panel {
      gap: 8px;
      padding: 5px 10px;
    }

    .metric-label {
      font-size: 8.5px;
    }

    .metric-value {
      font-size: 13.5px;
    }

    .metric-divider {
      height: 22px;
    }

    .chip-rack {
      gap: 6px;
      padding: 2px 0;
      flex-wrap: nowrap;
      overflow-x: auto;
    }

    .action-bar {
      flex-direction: column;
      align-items: stretch;
      gap: 7px;
    }

    .action-group {
      justify-content: space-between;
      gap: 4px;
      flex-wrap: nowrap;
    }

    .action-btn {
      flex: 1 1 0;
      padding: 7px 4px;
      font-size: 10.5px;
      white-space: nowrap;
    }

    .spin-btn {
      width: 100%;
      padding: 11px 16px;
      font-size: 12.5px;
    }
  }
</style>
