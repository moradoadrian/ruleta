<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { SoundEngine } from './audio/SoundEngine';
  import BettingTable from './components/BettingTable.svelte';
  import ControlDeck from './components/ControlDeck.svelte';
  import InfoDrawer from './components/InfoDrawer.svelte';
  import RouletteWheel from './components/RouletteWheel.svelte';
  import { RouletteEngine, type ChipDenomination, type EngineSnapshot, type PocketNumber } from './engine';

  const engine = new RouletteEngine({ initialBalance: 5000, tableMaxBet: 50000 });
  const sound = new SoundEngine();

  let snap = $state<EngineSnapshot>(engine.getSnapshot());
  let muted = $state(false);
  let isFullscreen = $state(false);
  let removeMode = $state(false);
  let drawerOpen = $state(false);
  let drawerTab = $state<'bets' | 'stats' | 'payouts'>('bets');
  let toastMessage = $state<string | null>(null);
  let liveClock = $state(formatClock());
  let winBanner = $state<{
    amount: number;
    profit: number;
    winningNumber: PocketNumber;
    color: 'red' | 'black' | 'green';
    big: boolean;
  } | null>(null);

  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let winBannerTimer: ReturnType<typeof setTimeout> | null = null;

  function formatClock(): string {
    const now = new Date();
    return now.toLocaleTimeString('es-ES', { hour12: false });
  }

  const unsubscribe = engine.subscribe((next) => {
    snap = next;
    if (next.activeBets.length === 0 && removeMode) {
      removeMode = false;
    }
  });

  function showToast(message: string): void {
    toastMessage = message;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastMessage = null;
    }, 2600);
  }

  function handleSelectChip(denom: ChipDenomination): void {
    removeMode = false;
    const res = engine.selectChip(denom);
    if (!res.ok && res.error) showToast(res.error);
    else sound.playChipPlace();
  }

  function handlePlaceBet(spotId: string): void {
    winBanner = null;
    const res = engine.placeBet(spotId);
    if (!res.ok && res.error) {
      showToast(res.error);
    } else {
      sound.playChipPlace();
    }
  }

  function handleRemoveBet(spotId: string): void {
    const res = engine.removeBet(spotId);
    if (res.ok) {
      sound.playChipRemove();
    } else if (res.error) {
      showToast(res.error);
    }
  }

  function handleUndo(): void {
    const res = engine.undo();
    if (res.ok) sound.playChipRemove();
  }

  function handleClear(): void {
    removeMode = false;
    const res = engine.clearBets();
    if (res.ok) sound.playClearFelt();
  }

  function handleRepeat(): void {
    winBanner = null;
    removeMode = false;
    const res = engine.repeatLastBets();
    if (res.ok) sound.playChipPlace();
    else if (res.error) showToast(res.error);
  }

  function handleDouble(): void {
    const res = engine.doubleBets();
    if (res.ok) sound.playChipPlace();
    else if (res.error) showToast(res.error);
  }

  function handleSpin(): void {
    winBanner = null;
    removeMode = false;
    const res = engine.startSpin();
    if (!res.ok) {
      showToast(res.error);
    } else if (typeof window !== 'undefined' && window.innerWidth <= 1100) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleSpinComplete(): void {
    const res = engine.completeSpin();
    if (!res.ok) return;

    const outcome = res.outcome;
    if (outcome.totalReturn > 0) {
      const isBig = outcome.totalReturn >= outcome.totalStake * 5 || outcome.netProfit >= 500;
      sound.playWin(isBig);
      winBanner = {
        amount: outcome.totalReturn,
        profit: outcome.netProfit,
        winningNumber: outcome.winningNumber,
        color: outcome.color,
        big: isBig,
      };
      if (winBannerTimer) clearTimeout(winBannerTimer);
      winBannerTimer = setTimeout(() => {
        winBanner = null;
      }, 4200);
    }
  }

  function handleRefill(): void {
    const res = engine.refillCredits(5000);
    if (res.ok) {
      sound.playChipPlace();
      showToast('Se añadieron $5.000 créditos virtuales.');
    }
  }

  function handleToggleMute(): void {
    muted = sound.toggleMute();
  }

  async function handleToggleFullscreen(): Promise<void> {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Pantalla completa no disponible en este navegador.');
    }
  }

  function openDrawer(tab: 'bets' | 'stats' | 'payouts'): void {
    drawerTab = tab;
    drawerOpen = true;
  }

  onMount(() => {
    const clockInterval = setInterval(() => {
      liveClock = formatClock();
    }, 1000);

    const onFsChange = () => {
      isFullscreen = Boolean(document.fullscreenElement);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' && snap.canSpin && !drawerOpen) {
        e.preventDefault();
        handleSpin();
      } else if ((e.key === 'z' || e.key === 'Z') && snap.canUndo && !drawerOpen) {
        handleUndo();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      } else if (e.key === 'Escape' && drawerOpen) {
        drawerOpen = false;
      }
    };

    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearInterval(clockInterval);
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  onDestroy(() => {
    unsubscribe();
    sound.destroy();
    if (toastTimer) clearTimeout(toastTimer);
    if (winBannerTimer) clearTimeout(winBannerTimer);
  });

  const isSpinning = $derived(snap.phase === 'spinning');
  const recentHistory = $derived(snap.history.slice(0, 16));
</script>

<div class="salon-shell">
  <!-- Live Studio Broadcast Header -->
  <header class="top-bar">
    <div class="brand">
      <span class="live-badge">
        <span class="live-dot"></span>
        LIVE
      </span>
      <div class="brand-text">
        <h1>FIRE BLAZE ROULETTE</h1>
        <span class="tabular">DOBLE CERO (0 · 00) · {liveClock} · CRÉDITOS VIRTUALES</span>
      </div>
    </div>

    <div class="header-actions">
      <button
        type="button"
        class="util-btn"
        onclick={() => openDrawer('bets')}
        title="Resumen de apuestas activas"
      >
        Apuestas <span class="util-count tabular">{snap.activeBets.length}</span>
      </button>
      <button
        type="button"
        class="util-btn"
        onclick={() => openDrawer('stats')}
        title="Estadísticas e historial completo"
      >
        Estadísticas
      </button>
      <button
        type="button"
        class="util-btn util-btn--circle"
        onclick={() => openDrawer('payouts')}
        title="Reglas y pagos"
        aria-label="Reglas y tabla de pagos"
      >
        ?
      </button>
      <button
        type="button"
        class="util-btn util-btn--circle"
        class:util-btn--muted={muted}
        onclick={handleToggleMute}
        title={muted ? 'Activar sonido (M)' : 'Silenciar sonido (M)'}
        aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
      >
        {muted ? '🔇' : '🔊'}
      </button>
      <button
        type="button"
        class="util-btn util-btn--circle"
        onclick={handleToggleFullscreen}
        title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
        aria-label="Alternar pantalla completa"
      >
        {isFullscreen ? '⤓' : '⤢'}
      </button>
    </div>
  </header>

  <!-- Main Live Studio Arena -->
  <main class="arena">
    <section class="arena-wheel">
      <RouletteWheel
        pendingSpin={snap.pendingSpin}
        lastOutcome={snap.lastOutcome}
        {sound}
        onSpinComplete={handleSpinComplete}
      />
    </section>

    <section class="arena-table">
      <BettingTable
        activeBets={snap.activeBets}
        lastOutcome={snap.lastOutcome}
        disabled={isSpinning}
        {removeMode}
        balance={snap.balance}
        selectedChip={snap.selectedChip}
        onSelectChip={handleSelectChip}
        onPlaceBet={handlePlaceBet}
        onRemoveBet={handleRemoveBet}
      />

      <!-- Live Broadcast Bottom Result Strip (matching Playtech Live history strip) -->
      <div class="live-history-bar">
        <div class="history-numbers" aria-label="Últimos números ganadores">
          {#if recentHistory.length === 0}
            <span class="ribbon-placeholder">Esperando primer giro · 38 casillas (0 · 00 · 1–36)</span>
          {:else}
            {#each recentHistory as item, idx (item.spinId)}
              <span
                class="hist-num hist-num--{item.color} tabular"
                class:hist-num--latest={idx === 0}
                title="Giro #{item.spinId}: {item.winningNumber}"
              >
                {item.winningNumber}
              </span>
            {/each}
          {/if}
        </div>

        <div class="table-limits tabular">
          <span class="limit-dot limit-dot--red"></span> {snap.statistics.redPct}%
          <span class="limit-dot limit-dot--black"></span> {snap.statistics.blackPct}%
          <span class="limit-sep">|</span>
          <span>Límites $1 – $50.000</span>
        </div>
      </div>
    </section>
  </main>

  <!-- Bottom Control Deck -->
  <footer class="bottom-deck">
    <ControlDeck
      balance={snap.balance}
      totalBet={snap.totalBet}
      lastWin={snap.lastOutcome?.totalReturn ?? 0}
      {isSpinning}
      canUndo={snap.canUndo}
      canRepeat={snap.canRepeat}
      canDouble={snap.canDouble}
      canSpin={snap.canSpin}
      hasBets={snap.activeBets.length > 0}
      {removeMode}
      onUndo={handleUndo}
      onClear={handleClear}
      onRepeat={handleRepeat}
      onDouble={handleDouble}
      onToggleRemoveMode={() => (removeMode = !removeMode)}
      onSpin={handleSpin}
      onRefill={handleRefill}
    />
  </footer>

  <!-- Fiery Golden Win Celebration Overlay -->
  {#if winBanner}
    <div class="win-banner" class:win-banner--big={winBanner.big} role="status" aria-live="polite">
      <div class="win-banner__rays" aria-hidden="true"></div>
      <span class="win-banner__badge win-banner__badge--{winBanner.color} tabular">
        {winBanner.winningNumber}
      </span>
      <span class="win-banner__eyebrow">
        {winBanner.big ? 'GRAN PREMIO FIRE BLAZE' : 'APUESTA GANADORA'}
      </span>
      <span class="win-banner__amount tabular">+${winBanner.amount.toLocaleString('es-ES')}</span>
      {#if winBanner.profit > 0}
        <span class="win-banner__sub tabular">
          Ganancia neta +${winBanner.profit.toLocaleString('es-ES')} créditos
        </span>
      {/if}
    </div>
  {/if}

  {#if toastMessage}
    <div class="toast" role="alert">{toastMessage}</div>
  {/if}

  <InfoDrawer
    open={drawerOpen}
    initialTab={drawerTab}
    activeBets={snap.activeBets}
    totalBet={snap.totalBet}
    history={snap.history}
    statistics={snap.statistics}
    {isSpinning}
    onClose={() => (drawerOpen = false)}
    onRemoveBet={handleRemoveBet}
  />
</div>

<style>
  .salon-shell {
    min-height: 100vh;
    min-height: 100dvh;
    max-width: 1520px;
    margin: 0 auto;
    padding: calc(10px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px));
    display: flex;
    flex-direction: column;
    gap: 12px;
    position: relative;
  }

  /* Broadcast Header */
  .top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding: 9px 14px;
    border-radius: var(--radius-md);
    background: rgba(12, 9, 15, 0.9);
    border: 1px solid rgba(255, 206, 102, 0.2);
    backdrop-filter: blur(10px);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .live-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 999px;
    background: linear-gradient(135deg, #e52518, #9c1108);
    color: #ffffff;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.14em;
    box-shadow: 0 0 14px rgba(229, 37, 24, 0.55);
  }

  .live-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #ffffff;
    animation: pulseGold 1.2s ease-in-out infinite;
  }

  .brand-text h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.14em;
    background: linear-gradient(180deg, #fff4cc 0%, #ffb732 60%, #e0611b 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    line-height: 1.1;
  }

  .brand-text span {
    font-size: 10px;
    letter-spacing: 0.1em;
    color: var(--text-muted);
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .util-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 12px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(255, 255, 255, 0.06);
    color: #ffffff;
    font-size: 12px;
    font-weight: 600;
    transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.14s ease;
  }

  .util-btn:hover {
    background: rgba(255, 206, 102, 0.18);
    border-color: var(--gold-main);
    transform: translateY(-1px);
  }

  .util-btn--circle {
    width: 34px;
    height: 34px;
    padding: 0;
    justify-content: center;
    font-size: 14px;
  }

  .util-btn--muted {
    opacity: 0.55;
  }

  .util-count {
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(255, 196, 62, 0.24);
    color: var(--gold-bright);
    font-size: 11px;
  }

  /* Main Arena */
  .arena {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(330px, 445px) 1fr;
    align-items: center;
    gap: 18px;
  }

  .arena-wheel {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .arena-table {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }

  /* Playtech-Live style Bottom History Strip */
  .live-history-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding: 8px 14px;
    border-radius: var(--radius-md);
    background: rgba(9, 8, 13, 0.92);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .history-numbers {
    display: flex;
    align-items: center;
    gap: 10px;
    overflow-x: auto;
    padding: 2px 0;
  }

  .ribbon-placeholder {
    font-size: 11.5px;
    color: var(--text-dim);
  }

  .hist-num {
    font-size: 14px;
    font-weight: 800;
    flex-shrink: 0;
    line-height: 1;
  }

  .hist-num--red {
    color: #ff3626;
  }

  .hist-num--black {
    color: #ffffff;
  }

  .hist-num--green {
    color: #24d164;
  }

  .hist-num--latest {
    min-width: 30px;
    height: 30px;
    padding: 0 6px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #ffffff !important;
    border: 1.5px solid #ffe49c;
    box-shadow: 0 0 14px rgba(255, 200, 72, 0.45);
  }

  .hist-num--latest.hist-num--red {
    background: linear-gradient(145deg, #d62418, #7d0c08);
  }

  .hist-num--latest.hist-num--black {
    background: linear-gradient(145deg, #272b36, #0d0f14);
  }

  .hist-num--latest.hist-num--green {
    background: linear-gradient(145deg, #16a34a, #095826);
  }

  .table-limits {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 11.5px;
    color: var(--text-muted);
  }

  .limit-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .limit-dot--red { background: #ff3626; }
  .limit-dot--black { background: #4a505e; }
  .limit-sep { opacity: 0.35; }

  /* Fiery Win Celebration Overlay */
  .win-banner {
    position: fixed;
    top: 86px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 90;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 16px 38px;
    border-radius: var(--radius-lg);
    background: radial-gradient(circle at 50% 0%, rgba(120, 32, 12, 0.96), rgba(16, 10, 14, 0.97));
    border: 1.5px solid #ffe082;
    box-shadow:
      0 22px 60px rgba(0, 0, 0, 0.85),
      0 0 46px rgba(255, 168, 42, 0.45);
    pointer-events: none;
    animation: fadeSlideUp 0.28s ease-out;
  }

  .win-banner--big {
    border-width: 2px;
    box-shadow:
      0 24px 70px rgba(0, 0, 0, 0.9),
      0 0 65px rgba(255, 145, 32, 0.68);
  }

  .win-banner__rays {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 340px;
    height: 340px;
    background: repeating-conic-gradient(
      from 0deg,
      rgba(255, 212, 92, 0.14) 0deg 12deg,
      transparent 12deg 24deg
    );
    animation: spinSlow 14s linear infinite;
    z-index: 0;
  }

  .win-banner__badge,
  .win-banner__eyebrow,
  .win-banner__amount,
  .win-banner__sub {
    position: relative;
    z-index: 1;
  }

  .win-banner__badge {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    font-weight: 800;
    color: #ffffff;
    border: 2px solid #ffe49c;
    margin-bottom: 2px;
  }

  .win-banner__badge--red { background: #dc2626; }
  .win-banner__badge--black { background: #1c202a; }
  .win-banner__badge--green { background: #16a34a; }

  .win-banner__eyebrow {
    font-family: var(--font-display);
    font-size: 11px;
    letter-spacing: 0.18em;
    color: var(--gold-bright);
  }

  .win-banner__amount {
    font-family: var(--font-sans);
    font-size: 32px;
    font-weight: 800;
    color: #ffffff;
    text-shadow: 0 0 18px rgba(255, 206, 86, 0.65);
    line-height: 1.05;
  }

  .win-banner__sub {
    font-size: 11.5px;
    color: #6ee7b7;
    font-weight: 600;
  }

  .toast {
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 120;
    padding: 10px 18px;
    border-radius: 999px;
    background: rgba(24, 12, 14, 0.96);
    border: 1px solid var(--gold-main);
    color: #ffffff;
    font-size: 12.5px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.72);
    animation: fadeSlideUp 0.2s ease-out;
  }

  @media (max-width: 1100px) {
    .arena {
      grid-template-columns: 1fr;
      gap: 14px;
    }
  }

  @media (max-width: 768px) {
    .salon-shell {
      padding: calc(8px + env(safe-area-inset-top, 0px)) 8px 0;
      gap: 8px;
    }

    .top-bar {
      padding: 7px 9px;
      gap: 6px;
    }

    .brand {
      gap: 7px;
      min-width: 0;
    }

    .brand-text h1 {
      font-size: 12.5px;
      letter-spacing: 0.1em;
    }

    .brand-text span {
      font-size: 9px;
      letter-spacing: 0.04em;
    }

    .header-actions {
      width: 100%;
      justify-content: space-between;
      gap: 5px;
    }

    .util-btn {
      padding: 6px 9px;
      font-size: 11px;
    }

    .util-btn--circle {
      width: 32px;
      height: 32px;
      font-size: 13px;
    }

    .bottom-deck {
      position: sticky;
      bottom: 0;
      z-index: 45;
      margin: 0 -8px;
      padding: 0 6px calc(8px + env(safe-area-inset-bottom, 0px));
      background: linear-gradient(180deg, rgba(7, 5, 8, 0) 0%, rgba(7, 5, 8, 0.92) 22%, rgba(7, 5, 8, 0.98) 100%);
    }
  }
</style>
