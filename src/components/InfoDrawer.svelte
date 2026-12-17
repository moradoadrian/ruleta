<script lang="ts">
  import { BET_CATALOG, PAYOUT_MULTIPLIERS } from '../engine/betCatalog';
  import { getPotentialPayout } from '../engine/payoutCalculator';
  import type { FavoriteBetPreset, GameStatistics, PlacedBet, SpinOutcome } from '../engine/types';
  import WheelStatsChart from './WheelStatsChart.svelte';

  interface Props {
    open: boolean;
    initialTab?: 'bets' | 'stats' | 'favorites' | 'payouts';
    activeBets: readonly PlacedBet[];
    totalBet: number;
    history: readonly SpinOutcome[];
    statistics: GameStatistics;
    showMapStats: boolean;
    fireBlazeEnabled: boolean;
    favorites: readonly FavoriteBetPreset[];
    isSpinning: boolean;
    onClose: () => void;
    onRemoveBet: (spotId: string) => void;
    onToggleMapStats: () => void;
    onApplyFavorite: (bets: readonly PlacedBet[]) => void;
    onSaveFavorite: () => void;
    onDeleteFavorite: (id: string) => void;
  }

  let {
    open,
    initialTab = 'bets',
    activeBets,
    totalBet,
    history,
    statistics,
    showMapStats,
    fireBlazeEnabled,
    favorites,
    isSpinning,
    onClose,
    onRemoveBet,
    onToggleMapStats,
    onApplyFavorite,
    onSaveFavorite,
    onDeleteFavorite,
  }: Props = $props();

  let activeTab = $state<'bets' | 'stats' | 'favorites' | 'payouts'>('bets');

  $effect(() => {
    if (open) {
      activeTab = initialTab;
    }
  });

  const maxFreq = $derived(Math.max(1, ...statistics.frequencies.map((f) => f.count)));

  const BUILTIN_FAVORITES: readonly FavoriteBetPreset[] = [
    {
      id: 'builtin-zeros',
      name: 'Vecinos del 0 y 00',
      bets: [
        { spotId: 'straight-0', amount: 10 },
        { spotId: 'straight-00', amount: 10 },
        { spotId: 'split-0-00', amount: 10 },
        { spotId: 'straight-2', amount: 5 },
        { spotId: 'straight-28', amount: 5 },
        { spotId: 'straight-1', amount: 5 },
        { spotId: 'straight-27', amount: 5 },
      ],
    },
    {
      id: 'builtin-corners',
      name: 'Cuadros Centrales + Ceros',
      bets: [
        { spotId: 'corner-14-15-17-18', amount: 25 },
        { spotId: 'corner-19-20-22-23', amount: 25 },
        { spotId: 'basket-0-00-1-2-3', amount: 25 },
      ],
    },
    {
      id: 'builtin-dozens',
      name: 'Doble Docena (1-24)',
      bets: [
        { spotId: 'dozen-1', amount: 50 },
        { spotId: 'dozen-2', amount: 50 },
      ],
    },
  ];

  const PAYOUT_GUIDE = [
    { name: 'Pleno', desc: '1 número exacto (0, 00 ó 1–36)', ratio: `${PAYOUT_MULTIPLIERS.straight}:1`, prob: '2.63%' },
    { name: 'Caballo', desc: '2 números adyacentes (incl. 0/00)', ratio: `${PAYOUT_MULTIPLIERS.split}:1`, prob: '5.26%' },
    { name: 'Transversal', desc: '3 números en fila o tríos con 0/00', ratio: `${PAYOUT_MULTIPLIERS.street}:1`, prob: '7.89%' },
    { name: 'Cuadro', desc: '4 números en cruce', ratio: `${PAYOUT_MULTIPLIERS.corner}:1`, prob: '10.53%' },
    { name: 'Línea Superior (Canasta)', desc: '5 números: 0, 00, 1, 2 y 3', ratio: `${PAYOUT_MULTIPLIERS.basket}:1`, prob: '13.16%' },
    { name: 'Seisena', desc: '6 números (2 transversales)', ratio: `${PAYOUT_MULTIPLIERS.sixLine}:1`, prob: '15.79%' },
    { name: 'Docena / Columna (2to1)', desc: '12 números', ratio: `${PAYOUT_MULTIPLIERS.dozen}:1`, prob: '31.58%' },
    { name: 'Rojo / Negro / Par / Impar / 1-18 / 19-36', desc: '18 números (pierden con 0 y 00)', ratio: `${PAYOUT_MULTIPLIERS.red}:1`, prob: '47.37%' },
  ] as const;

  function presetCost(bets: readonly PlacedBet[]): number {
    return bets.reduce((sum, b) => sum + b.amount, 0);
  }
</script>

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="drawer-backdrop" onclick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <aside class="drawer" aria-label="Panel de apuestas, estadísticas y favoritas">
      <header class="drawer-header">
        <div class="drawer-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            class="tab-btn"
            class:tab-btn--active={activeTab === 'bets'}
            aria-selected={activeTab === 'bets'}
            onclick={() => (activeTab = 'bets')}
          >
            Apuestas ({activeBets.length})
          </button>
          <button
            type="button"
            role="tab"
            class="tab-btn"
            class:tab-btn--active={activeTab === 'stats'}
            aria-selected={activeTab === 'stats'}
            onclick={() => (activeTab = 'stats')}
          >
            Estadísticas
          </button>
          <button
            type="button"
            role="tab"
            class="tab-btn"
            class:tab-btn--active={activeTab === 'favorites'}
            aria-selected={activeTab === 'favorites'}
            onclick={() => (activeTab = 'favorites')}
          >
            ★ Favoritas
          </button>
          <button
            type="button"
            role="tab"
            class="tab-btn"
            class:tab-btn--active={activeTab === 'payouts'}
            aria-selected={activeTab === 'payouts'}
            onclick={() => (activeTab = 'payouts')}
          >
            Pagos
          </button>
        </div>
        <button type="button" class="close-btn" onclick={onClose} aria-label="Cerrar panel">✕</button>
      </header>

      <div class="drawer-body">
        {#if activeTab === 'bets'}
          {#if activeBets.length === 0}
            <div class="empty-state">
              <p>No hay apuestas activas en la mesa.</p>
              <span>Toca o desliza el dedo sobre el tapete (o abre la pista Vecinos) para colocar fichas.</span>
            </div>
          {:else}
            <div class="bets-summary-head tabular">
              <span>Total en juego: <strong>${totalBet.toLocaleString('es-ES')}</strong></span>
              <span>{activeBets.length} {activeBets.length === 1 ? 'posición' : 'posiciones'}</span>
            </div>
            <ul class="bet-list">
              {#each activeBets as bet (bet.spotId)}
                {@const spot = BET_CATALOG.get(bet.spotId)!}
                {@const potential = getPotentialPayout(bet)}
                <li class="bet-item">
                  <div class="bet-item__info">
                    <span class="bet-item__title">{spot.label}</span>
                    <span class="bet-item__meta">
                      Paga {spot.payoutMultiplier}:1 · Retorno base ${potential.totalReturn.toLocaleString('es-ES')}
                    </span>
                  </div>
                  <div class="bet-item__right">
                    <span class="bet-item__stake tabular">${bet.amount.toLocaleString('es-ES')}</span>
                    <button
                      type="button"
                      class="bet-remove-btn"
                      disabled={isSpinning}
                      onclick={() => onRemoveBet(bet.spotId)}
                      title="Eliminar esta apuesta"
                      aria-label="Eliminar apuesta {spot.label}"
                    >
                      ✕
                    </button>
                  </div>
                </li>
              {/each}
            </ul>
          {/if}
        {:else if activeTab === 'stats'}
          <!-- Playtech Live Style Map Stats Toggle -->
          <div class="map-toggle-row">
            <span>Mostrar las estadísticas en el mapa</span>
            <button
              type="button"
              role="switch"
              aria-checked={showMapStats}
              class="switch-btn"
              class:switch-btn--on={showMapStats}
              onclick={onToggleMapStats}
              aria-label="Mostrar estadísticas en el mapa"
            >
              <span class="switch-knob"></span>
            </button>
          </div>

          {#if statistics.totalSpins === 0}
            <div class="empty-state">
              <p>Sin giros registrados aún.</p>
              <span>La gráfica circular de ruleta, porcentajes en el mapa y números calientes/fríos aparecerán tras el primer giro.</span>
            </div>
          {:else}
            <!-- Circular 38-Pocket Distribution Wheel Chart (matching 0:56 of video) -->
            <WheelStatsChart {statistics} />

            <!-- Even / Odd & Low / High -->
            <section class="stats-section">
              <div class="stat-group">
                <div class="stat-labels tabular">
                  <span>Par {statistics.evenPct}% ({statistics.evenCount})</span>
                  <span>Impar {statistics.oddPct}% ({statistics.oddCount})</span>
                </div>
                <div class="ratio-bar">
                  <span class="bar-gold" style:width="{statistics.evenPct}%"></span>
                  <span class="bar-muted" style:width="{statistics.oddPct}%"></span>
                </div>
              </div>

              <div class="stat-group">
                <div class="stat-labels tabular">
                  <span>1-18: {statistics.lowPct}%</span>
                  <span>19-36: {statistics.highPct}%</span>
                </div>
                <div class="ratio-bar">
                  <span class="bar-emerald" style:width="{statistics.lowPct}%"></span>
                  <span class="bar-slate" style:width="{statistics.highPct}%"></span>
                </div>
              </div>

              <div class="mini-grid tabular">
                <div class="mini-card"><span>1-12</span><strong>{statistics.dozenPcts[0]}%</strong></div>
                <div class="mini-card"><span>13-24</span><strong>{statistics.dozenPcts[1]}%</strong></div>
                <div class="mini-card"><span>25-36</span><strong>{statistics.dozenPcts[2]}%</strong></div>
                <div class="mini-card"><span>Col 1</span><strong>{statistics.columnPcts[0]}%</strong></div>
                <div class="mini-card"><span>Col 2</span><strong>{statistics.columnPcts[1]}%</strong></div>
                <div class="mini-card"><span>Col 3</span><strong>{statistics.columnPcts[2]}%</strong></div>
              </div>
            </section>

            <!-- 38-Pocket Frequency Heatmap -->
            <section class="stats-section">
              <h3 class="stats-heading">Frecuencia de las 38 casillas</h3>
              <div class="freq-grid tabular">
                {#each statistics.frequencies as f}
                  <div
                    class="freq-cell freq-cell--{f.color}"
                    style:opacity={f.count === 0 ? 0.38 : 0.65 + (f.count / maxFreq) * 0.35}
                    title="Casilla {f.number}: {f.count} veces ({f.percentage}%)"
                  >
                    <span class="freq-num">{f.number}</span>
                    <span class="freq-cnt">{f.count}</span>
                  </div>
                {/each}
              </div>
            </section>

            <!-- Recent Spin History -->
            <section class="stats-section">
              <h3 class="stats-heading">Últimos resultados</h3>
              <ul class="history-list tabular">
                {#each history.slice(0, 30) as spin (spin.spinId)}
                  <li class="history-item">
                    <span class="hist-badge hist-badge--{spin.color}">{spin.winningNumber}</span>
                    <span class="hist-id">
                      #{spin.spinId}
                      {#if spin.fireBlazeHitMultiplier}
                        <em class="hist-fire">🔥×{spin.fireBlazeHitMultiplier}</em>
                      {/if}
                    </span>
                    <span class="hist-stake">${spin.totalStake.toLocaleString('es-ES')}</span>
                    <span class="hist-net" class:hist-net--pos={spin.netProfit > 0} class:hist-net--neg={spin.netProfit < 0}>
                      {spin.netProfit >= 0 ? `+$${spin.netProfit.toLocaleString('es-ES')}` : `-$${Math.abs(spin.netProfit).toLocaleString('es-ES')}`}
                    </span>
                  </li>
                {/each}
              </ul>
            </section>
          {/if}
        {:else if activeTab === 'favorites'}
          <section class="stats-section">
            <div class="fav-save-box">
              <div>
                <strong>Guardar mesa actual</strong>
                <p>Guarda tu combinación activa para repetirla con un solo toque.</p>
              </div>
              <button
                type="button"
                class="fav-save-btn"
                disabled={isSpinning || activeBets.length === 0}
                onclick={onSaveFavorite}
              >
                + Guardar
              </button>
            </div>

            {#if favorites.length > 0}
              <h3 class="stats-heading">Mis jugadas guardadas</h3>
              <ul class="fav-list">
                {#each favorites as fav (fav.id)}
                  <li class="fav-card">
                    <div class="fav-info">
                      <strong>{fav.name}</strong>
                      <span class="tabular">{fav.bets.length} posiciones · ${presetCost(fav.bets).toLocaleString('es-ES')}</span>
                    </div>
                    <div class="fav-actions">
                      <button
                        type="button"
                        class="fav-apply-btn"
                        disabled={isSpinning}
                        onclick={() => { onApplyFavorite(fav.bets); onClose(); }}
                      >
                        Apostar
                      </button>
                      <button
                        type="button"
                        class="bet-remove-btn"
                        onclick={() => onDeleteFavorite(fav.id)}
                        aria-label="Eliminar favorita {fav.name}"
                      >
                        ✕
                      </button>
                    </div>
                  </li>
                {/each}
              </ul>
            {/if}

            <h3 class="stats-heading">Jugadas recomendadas</h3>
            <ul class="fav-list">
              {#each BUILTIN_FAVORITES as preset (preset.id)}
                <li class="fav-card">
                  <div class="fav-info">
                    <strong>{preset.name}</strong>
                    <span class="tabular">{preset.bets.length} posiciones · ${presetCost(preset.bets).toLocaleString('es-ES')}</span>
                  </div>
                  <button
                    type="button"
                    class="fav-apply-btn"
                    disabled={isSpinning}
                    onclick={() => { onApplyFavorite(preset.bets); onClose(); }}
                  >
                    Apostar
                  </button>
                </li>
              {/each}
            </ul>
          </section>
        {:else}
          <section class="stats-section">
            <h3 class="stats-heading">Reglas y Pagos · Ruleta Doble Cero (0 · 00)</h3>
            <p class="rules-note">
              Cilindro americano oficial de doble cero (38 casillas: 0, 00 y 1–36). Los resultados se generan criptográficamente antes de la animación.
              {#if fireBlazeEnabled}
                <br /><br />
                <strong>🔥 Modo Fire Blaze activo:</strong> en cada giro se iluminan de 2 a 5 <em>Números en Llamas</em> con multiplicadores de <strong>×50 hasta ×500</strong> para apuestas directas internas (Pleno, Caballo, Transversal, Cuadro y Línea Superior).
              {/if}
            </p>
            <table class="payout-table">
              <thead>
                <tr>
                  <th>Apuesta</th>
                  <th>Pago</th>
                  <th>Prob.</th>
                </tr>
              </thead>
              <tbody class="tabular">
                {#each PAYOUT_GUIDE as row}
                  <tr>
                    <td>
                      <strong>{row.name}</strong>
                      <div class="payout-desc">{row.desc}</div>
                    </td>
                    <td class="payout-ratio">{row.ratio}</td>
                    <td>{row.prob}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </section>
        {/if}
      </div>
    </aside>
  </div>
{/if}

<style>
  .drawer-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(3, 2, 5, 0.78);
    backdrop-filter: blur(5px);
    z-index: 100;
    display: flex;
    justify-content: flex-end;
  }

  .drawer {
    width: min(450px, 100vw);
    height: 100%;
    background: linear-gradient(180deg, #140f18 0%, #09060b 100%);
    border-left: 1px solid var(--gold-dim);
    display: flex;
    flex-direction: column;
    box-shadow: -16px 0 46px rgba(0, 0, 0, 0.8);
  }

  .drawer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--gold-faint);
  }

  .drawer-tabs {
    display: flex;
    gap: 4px;
    overflow-x: auto;
  }

  .tab-btn {
    padding: 6px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid transparent;
    background: transparent;
    color: var(--text-muted);
    font-size: 11.5px;
    font-weight: 600;
    white-space: nowrap;
  }

  .tab-btn--active {
    background: rgba(255, 198, 62, 0.16);
    border-color: var(--gold-dim);
    color: var(--gold-bright);
  }

  .close-btn {
    width: 30px;
    height: 30px;
    flex-shrink: 0;
    border-radius: 50%;
    border: 1px solid var(--gold-faint);
    background: rgba(255, 255, 255, 0.05);
    color: var(--text-ivory);
    font-size: 13px;
  }

  .drawer-body {
    flex: 1;
    overflow-y: auto;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .map-toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
    font-size: 12.5px;
    font-weight: 600;
  }

  .switch-btn {
    position: relative;
    width: 44px;
    height: 24px;
    border-radius: 999px;
    border: none;
    background: #3b3f4c;
    padding: 0;
    transition: background-color 0.2s ease;
  }

  .switch-btn--on {
    background: #f59e0b;
  }

  .switch-knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.45);
    transition: transform 0.2s ease;
  }

  .switch-btn--on .switch-knob {
    transform: translateX(20px);
  }

  .empty-state {
    text-align: center;
    padding: 36px 18px;
    color: var(--text-muted);
  }

  .empty-state p { margin: 0 0 8px; color: var(--text-ivory); font-weight: 600; }
  .empty-state span { font-size: 12px; line-height: 1.5; }

  .bets-summary-head {
    display: flex;
    justify-content: space-between;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    background: rgba(255, 198, 62, 0.1);
    border: 1px solid var(--gold-faint);
    font-size: 12.5px;
  }

  .bets-summary-head strong { color: var(--gold-bright); }

  .bet-list, .fav-list, .history-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .bet-item, .fav-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    background: rgba(255, 255, 255, 0.035);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  .bet-item__info, .fav-info { display: flex; flex-direction: column; gap: 3px; }
  .bet-item__title, .fav-info strong { font-size: 13px; font-weight: 600; color: #ffffff; }
  .bet-item__meta, .fav-info span { font-size: 11px; color: var(--text-muted); }

  .bet-item__right, .fav-actions { display: flex; align-items: center; gap: 8px; }
  .bet-item__stake { font-weight: 700; color: var(--gold-bright); font-size: 13px; }

  .bet-remove-btn {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 1px solid rgba(248, 113, 113, 0.4);
    background: rgba(214, 36, 24, 0.22);
    color: #fca5a5;
    font-size: 11px;
  }

  .fav-save-box {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px;
    border-radius: var(--radius-md);
    background: rgba(255, 198, 62, 0.1);
    border: 1px solid var(--gold-dim);
  }

  .fav-save-box p { margin: 3px 0 0; font-size: 11px; color: var(--text-muted); }

  .fav-save-btn, .fav-apply-btn {
    padding: 7px 12px;
    border-radius: 999px;
    border: 1px solid #ffe49c;
    background: linear-gradient(135deg, #f3c453, #c87b16);
    color: #160a02;
    font-size: 11.5px;
    font-weight: 700;
    white-space: nowrap;
  }

  .fav-save-btn:disabled, .fav-apply-btn:disabled {
    opacity: 0.35;
  }

  .stats-section { display: flex; flex-direction: column; gap: 10px; }

  .stats-heading {
    margin: 0;
    font-family: var(--font-display);
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--gold-bright);
  }

  .stat-group { display: flex; flex-direction: column; gap: 5px; }
  .stat-labels { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--text-muted); }
  .ratio-bar { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: rgba(255, 255, 255, 0.08); }
  .bar-gold { background: var(--gold-main); }
  .bar-muted { background: #525768; }
  .bar-emerald { background: #16a34a; }
  .bar-slate { background: #3b5998; }

  .mini-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .mini-card {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 7px 9px;
    border-radius: var(--radius-sm);
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.07);
    font-size: 11px;
    color: var(--text-muted);
  }
  .mini-card strong { color: #ffffff; }

  .freq-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
  .freq-cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 4px 2px;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.14);
  }
  .freq-cell--red, .hist-badge--red { background: var(--red-pocket); }
  .freq-cell--black, .hist-badge--black { background: #232630; }
  .freq-cell--green, .hist-badge--green { background: var(--green-pocket); }
  .freq-num { font-size: 11px; font-weight: 700; }
  .freq-cnt { font-size: 9.5px; color: rgba(255, 255, 255, 0.85); }

  .history-item {
    display: grid;
    grid-template-columns: 32px 1fr auto auto;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.035);
    font-size: 11.5px;
  }

  .hist-badge {
    width: 28px;
    height: 28px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-size: 11.5px;
    border: 1px solid rgba(255, 255, 255, 0.28);
  }

  .hist-fire {
    font-style: normal;
    margin-left: 5px;
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(255, 130, 24, 0.25);
    color: #ffd06b;
    font-size: 10px;
    font-weight: 700;
  }

  .hist-id, .hist-stake { color: var(--text-muted); }
  .hist-net { font-weight: 700; color: var(--text-muted); }
  .hist-net--pos { color: #4ade80; }
  .hist-net--neg { color: #f87171; }

  .rules-note { margin: 0; font-size: 12px; line-height: 1.55; color: var(--text-muted); }
  .rules-note strong { color: var(--gold-bright); }

  .payout-table { width: 100%; border-collapse: collapse; font-size: 12px; }
  .payout-table th { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--gold-dim); color: var(--gold-bright); font-weight: 600; }
  .payout-table td { padding: 9px 6px; border-bottom: 1px solid rgba(255, 255, 255, 0.07); vertical-align: top; }
  .payout-desc { font-size: 11px; color: var(--text-muted); margin-top: 2px; }
  .payout-ratio { color: var(--gold-bright); font-weight: 700; white-space: nowrap; }
</style>
