<script lang="ts">
  import { BET_CATALOG, PAYOUT_MULTIPLIERS } from '../engine/betCatalog';
  import { getPotentialPayout } from '../engine/payoutCalculator';
  import type { GameStatistics, PlacedBet, SpinOutcome } from '../engine/types';

  interface Props {
    open: boolean;
    initialTab?: 'bets' | 'stats' | 'payouts';
    activeBets: readonly PlacedBet[];
    totalBet: number;
    history: readonly SpinOutcome[];
    statistics: GameStatistics;
    isSpinning: boolean;
    onClose: () => void;
    onRemoveBet: (spotId: string) => void;
  }

  let {
    open,
    initialTab = 'bets',
    activeBets,
    totalBet,
    history,
    statistics,
    isSpinning,
    onClose,
    onRemoveBet,
  }: Props = $props();

  let activeTab = $state<'bets' | 'stats' | 'payouts'>('bets');

  $effect(() => {
    if (open) {
      activeTab = initialTab;
    }
  });

  const maxFreq = $derived(Math.max(1, ...statistics.frequencies.map((f) => f.count)));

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
</script>

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="drawer-backdrop" onclick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <aside class="drawer" aria-label="Panel de apuestas y estadísticas">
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
              <span>Selecciona una ficha y toca cualquier número, línea o cruce del tapete (incluyendo 0 y 00).</span>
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
                      Paga {spot.payoutMultiplier}:1 · Retorno potencial ${potential.totalReturn.toLocaleString('es-ES')}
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
          {#if statistics.totalSpins === 0}
            <div class="empty-state">
              <p>Sin giros registrados aún.</p>
              <span>Las estadísticas de color, paridad, frecuencias (0, 00, 1–36) y números calientes aparecerán tras el primer giro.</span>
            </div>
          {:else}
            <section class="stats-section">
              <h3 class="stats-heading">Distribución ({statistics.totalSpins} giros)</h3>

              <div class="stat-group">
                <div class="stat-labels tabular">
                  <span class="lbl-red">Rojo {statistics.redPct}% ({statistics.redCount})</span>
                  <span class="lbl-green">0/00: {statistics.greenPct}%</span>
                  <span class="lbl-black">Negro {statistics.blackPct}% ({statistics.blackCount})</span>
                </div>
                <div class="ratio-bar">
                  <span class="bar-red" style:width="{statistics.redPct}%"></span>
                  <span class="bar-green" style:width="{statistics.greenPct}%"></span>
                  <span class="bar-black" style:width="{statistics.blackPct}%"></span>
                </div>
              </div>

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
                <div class="mini-card"><span>1-12</span><strong>{statistics.dozenCounts[0]}</strong></div>
                <div class="mini-card"><span>13-24</span><strong>{statistics.dozenCounts[1]}</strong></div>
                <div class="mini-card"><span>25-36</span><strong>{statistics.dozenCounts[2]}</strong></div>
                <div class="mini-card"><span>Col 1</span><strong>{statistics.columnCounts[0]}</strong></div>
                <div class="mini-card"><span>Col 2</span><strong>{statistics.columnCounts[1]}</strong></div>
                <div class="mini-card"><span>Col 3</span><strong>{statistics.columnCounts[2]}</strong></div>
              </div>
            </section>

            <section class="stats-section">
              <div class="hot-cold-row">
                <div>
                  <h3 class="stats-heading">Calientes</h3>
                  <div class="pill-row">
                    {#each statistics.hotNumbers as item}
                      <span class="stat-pill stat-pill--{item.color} tabular">
                        {item.number} <small>×{item.count}</small>
                      </span>
                    {/each}
                  </div>
                </div>
                <div>
                  <h3 class="stats-heading">Fríos</h3>
                  <div class="pill-row">
                    {#each statistics.coldNumbers as item}
                      <span class="stat-pill stat-pill--{item.color} tabular">
                        {item.number} <small>×{item.count}</small>
                      </span>
                    {/each}
                  </div>
                </div>
              </div>
            </section>

            <section class="stats-section">
              <h3 class="stats-heading">Frecuencia de las 38 casillas (0 · 00 · 1–36)</h3>
              <div class="freq-grid tabular">
                {#each statistics.frequencies as f}
                  <div
                    class="freq-cell freq-cell--{f.color}"
                    style:opacity={f.count === 0 ? 0.4 : 0.65 + (f.count / maxFreq) * 0.35}
                    title="Casilla {f.number}: {f.count} veces ({f.percentage}%)"
                  >
                    <span class="freq-num">{f.number}</span>
                    <span class="freq-cnt">{f.count}</span>
                  </div>
                {/each}
              </div>
            </section>

            <section class="stats-section">
              <h3 class="stats-heading">Historial reciente</h3>
              <ul class="history-list tabular">
                {#each history.slice(0, 30) as spin (spin.spinId)}
                  <li class="history-item">
                    <span class="hist-badge hist-badge--{spin.color}">{spin.winningNumber}</span>
                    <span class="hist-id">Giro #{spin.spinId}</span>
                    <span class="hist-stake">Apuesta: ${spin.totalStake.toLocaleString('es-ES')}</span>
                    <span class="hist-net" class:hist-net--pos={spin.netProfit > 0} class:hist-net--neg={spin.netProfit < 0}>
                      {spin.netProfit >= 0 ? `+$${spin.netProfit.toLocaleString('es-ES')}` : `-$${Math.abs(spin.netProfit).toLocaleString('es-ES')}`}
                    </span>
                  </li>
                {/each}
              </ul>
            </section>
          {/if}
        {:else}
          <section class="stats-section">
            <h3 class="stats-heading">Reglas y Pagos · Ruleta Doble Cero (0 · 00)</h3>
            <p class="rules-note">
              Cilindro americano oficial de doble cero (38 casillas: 0, 00 y 1–36). Los resultados se determinan mediante generador criptográfico independiente antes de iniciar la animación. Créditos exclusivamente virtuales.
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
    background: rgba(3, 2, 5, 0.75);
    backdrop-filter: blur(5px);
    z-index: 100;
    display: flex;
    justify-content: flex-end;
  }

  .drawer {
    width: min(440px, 100vw);
    height: 100%;
    background: linear-gradient(180deg, #140f17 0%, #09060b 100%);
    border-left: 1px solid var(--gold-dim);
    display: flex;
    flex-direction: column;
    box-shadow: -16px 0 46px rgba(0, 0, 0, 0.8);
  }

  .drawer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px;
    border-bottom: 1px solid var(--gold-faint);
  }

  .drawer-tabs {
    display: flex;
    gap: 6px;
  }

  .tab-btn {
    padding: 7px 12px;
    border-radius: var(--radius-sm);
    border: 1px solid transparent;
    background: transparent;
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 600;
  }

  .tab-btn--active {
    background: rgba(255, 198, 62, 0.16);
    border-color: var(--gold-dim);
    color: var(--gold-bright);
  }

  .close-btn {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 1px solid var(--gold-faint);
    background: rgba(255, 255, 255, 0.05);
    color: var(--text-ivory);
    font-size: 13px;
  }

  .drawer-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .empty-state {
    text-align: center;
    padding: 40px 20px;
    color: var(--text-muted);
  }

  .empty-state p {
    margin: 0 0 8px;
    color: var(--text-ivory);
    font-weight: 600;
  }

  .empty-state span {
    font-size: 12.5px;
    line-height: 1.5;
  }

  .bets-summary-head {
    display: flex;
    justify-content: space-between;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    background: rgba(255, 198, 62, 0.1);
    border: 1px solid var(--gold-faint);
    font-size: 12.5px;
  }

  .bets-summary-head strong {
    color: var(--gold-bright);
  }

  .bet-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .bet-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    background: rgba(255, 255, 255, 0.035);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  .bet-item__info {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .bet-item__title {
    font-size: 13px;
    font-weight: 600;
    color: #ffffff;
  }

  .bet-item__meta {
    font-size: 11px;
    color: var(--text-muted);
  }

  .bet-item__right {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .bet-item__stake {
    font-weight: 700;
    color: var(--gold-bright);
    font-size: 13px;
  }

  .bet-remove-btn {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 1px solid rgba(248, 113, 113, 0.4);
    background: rgba(214, 36, 24, 0.22);
    color: #fca5a5;
    font-size: 11px;
  }

  .stats-section {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .stats-heading {
    margin: 0;
    font-family: var(--font-display);
    font-size: 11.5px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--gold-bright);
  }

  .stat-group {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .stat-labels {
    display: flex;
    justify-content: space-between;
    font-size: 11.5px;
    color: var(--text-muted);
  }

  .lbl-red { color: #ff5b4d; }
  .lbl-green { color: #34d399; }
  .lbl-black { color: #ffffff; }

  .ratio-bar {
    display: flex;
    height: 8px;
    border-radius: 999px;
    overflow: hidden;
    background: rgba(255, 255, 255, 0.08);
  }

  .bar-red { background: var(--red-pocket); }
  .bar-green { background: var(--green-pocket); }
  .bar-black { background: #3b404e; }
  .bar-gold { background: var(--gold-main); }
  .bar-muted { background: #525768; }
  .bar-emerald { background: #16a34a; }
  .bar-slate { background: #3b5998; }

  .mini-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }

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

  .mini-card strong {
    color: #ffffff;
  }

  .hot-cold-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .pill-row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 6px;
  }

  .stat-pill {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 3px 7px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    color: #ffffff;
    border: 1px solid rgba(255, 255, 255, 0.18);
  }

  .stat-pill small {
    font-weight: 500;
    opacity: 0.8;
    font-size: 9.5px;
  }

  .stat-pill--red, .freq-cell--red, .hist-badge--red { background: var(--red-pocket); }
  .stat-pill--black, .freq-cell--black, .hist-badge--black { background: #232630; }
  .stat-pill--green, .freq-cell--green, .hist-badge--green { background: var(--green-pocket); }

  .freq-grid {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 4px;
  }

  .freq-cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 4px 2px;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.14);
  }

  .freq-num { font-size: 11px; font-weight: 700; }
  .freq-cnt { font-size: 9.5px; color: rgba(255, 255, 255, 0.85); }

  .history-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .history-item {
    display: grid;
    grid-template-columns: 32px 70px 1fr auto;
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

  .hist-id, .hist-stake { color: var(--text-muted); }
  .hist-net { font-weight: 700; color: var(--text-muted); }
  .hist-net--pos { color: #4ade80; }
  .hist-net--neg { color: #f87171; }

  .rules-note {
    margin: 0;
    font-size: 12px;
    line-height: 1.55;
    color: var(--text-muted);
  }

  .payout-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  .payout-table th {
    text-align: left;
    padding: 8px 6px;
    border-bottom: 1px solid var(--gold-dim);
    color: var(--gold-bright);
    font-weight: 600;
  }

  .payout-table td {
    padding: 9px 6px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    vertical-align: top;
  }

  .payout-desc {
    font-size: 11px;
    color: var(--text-muted);
    margin-top: 2px;
  }

  .payout-ratio {
    color: var(--gold-bright);
    font-weight: 700;
    white-space: nowrap;
  }
</style>
