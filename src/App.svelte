<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { CroupierVoice } from './audio/CroupierVoice';
  import { SoundEngine } from './audio/SoundEngine';
  import BettingTable from './components/BettingTable.svelte';
  import ControlDeck from './components/ControlDeck.svelte';
  import InfoDrawer from './components/InfoDrawer.svelte';
  import RouletteWheel from './components/RouletteWheel.svelte';
  import {
    RouletteEngine,
    type ActionResult,
    type ChipDenomination,
    type EngineSnapshot,
    type FavoriteBetPreset,
    type FireBlazeNumber,
    type PlacedBet,
    type PocketNumber,
  } from './engine';

  const FAVORITES_KEY = 'fire-blaze-roulette-favorites-v1';

  const engine = new RouletteEngine({
    initialBalance: 5000,
    tableMaxBet: 50000,
    fireBlazeEnabled: true,
  });
  const sound = new SoundEngine();
  const voice = new CroupierVoice();

  let snap = $state<EngineSnapshot>(engine.getSnapshot());
  let wheelSectionEl: HTMLElement | null = $state(null);
  let showSplash = $state(true);
  let muted = $state(false);
  let voiceEnabled = $state(false);
  let showMapStats = $state(true);
  let tableViewMode = $state<'grid' | 'racetrack'>('grid');
  let isFullscreen = $state(false);
  let removeMode = $state(false);
  let drawerOpen = $state(false);
  let drawerTab = $state<'bets' | 'stats' | 'favorites' | 'payouts'>('bets');
  let favorites = $state<FavoriteBetPreset[]>([]);
  let activeFireNumbers = $state<readonly FireBlazeNumber[]>([]);
  let insufficientModalOpen = $state(false);
  let toastMessage = $state<string | null>(null);
  let liveClock = $state(formatClock());
  let winBanner = $state<{
    amount: number;
    profit: number;
    winningNumber: PocketNumber;
    color: 'red' | 'black' | 'green';
    fireMult: number | null;
    big: boolean;
  } | null>(null);

  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let winBannerTimer: ReturnType<typeof setTimeout> | null = null;

  function formatClock(): string {
    return new Date().toLocaleTimeString('es-ES', { hour12: false });
  }

  function loadFavorites(): FavoriteBetPreset[] {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function persistFavorites(list: FavoriteBetPreset[]): void {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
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

  function handleEngineFailure(res: ActionResult): void {
    if (res.insufficientFunds) {
      insufficientModalOpen = true;
    } else if (res.error) {
      showToast(res.error);
    }
  }

  function handleSelectChip(denom: ChipDenomination): void {
    removeMode = false;
    const res = engine.selectChip(denom);
    if (!res.ok) handleEngineFailure(res);
    else sound.playChipPlace();
  }

  function handlePlaceBet(spotId: string): void {
    winBanner = null;
    const res = engine.placeBet(spotId);
    if (!res.ok) handleEngineFailure(res);
    else sound.playChipPlace();
  }

  function handlePlaceNeighbors(center: PocketNumber, radius: number): void {
    winBanner = null;
    const res = engine.placeNeighborBet(center, radius);
    if (!res.ok) handleEngineFailure(res);
    else {
      sound.playChipPlace();
      showToast(`Vecinos de ${center} (${radius * 2 + 1} fichas)`);
    }
  }

  function handleRemoveBet(spotId: string): void {
    const res = engine.removeBet(spotId);
    if (res.ok) sound.playChipRemove();
    else handleEngineFailure(res);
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
    else handleEngineFailure(res);
  }

  function handleDouble(): void {
    const res = engine.doubleBets();
    if (res.ok) sound.playChipPlace();
    else handleEngineFailure(res);
  }

  function handleApplyFavorite(bets: readonly PlacedBet[]): void {
    winBanner = null;
    removeMode = false;
    const res = engine.applyBetBatch(bets);
    if (res.ok) {
      sound.playChipPlace();
      showToast('Jugada favorita aplicada.');
    } else {
      handleEngineFailure(res);
    }
  }

  function handleSaveFavorite(): void {
    if (snap.activeBets.length === 0) return;
    const nextIdx = favorites.length + 1;
    const preset: FavoriteBetPreset = {
      id: `fav-${Date.now()}`,
      name: `Mi Jugada #${nextIdx}`,
      bets: snap.activeBets.map((b) => ({ spotId: b.spotId, amount: b.amount })),
    };
    favorites = [preset, ...favorites].slice(0, 10);
    persistFavorites(favorites);
    showToast(`Guardada como "${preset.name}".`);
  }

  function handleDeleteFavorite(id: string): void {
    favorites = favorites.filter((f) => f.id !== id);
    persistFavorites(favorites);
  }

  function handleToggleFireBlaze(): void {
    const res = engine.setFireBlazeEnabled(!snap.fireBlazeEnabled);
    if (!res.ok) handleEngineFailure(res);
    else {
      activeFireNumbers = [];
      showToast(
        snap.fireBlazeEnabled
          ? '🔥 Modo Fire Blaze activado (multiplicadores ×50–×500).'
          : 'Modo Ruleta Clásica activado (pagos estándar 35:1).',
      );
    }
  }

  function scrollToWheel(): void {
    if (typeof window === 'undefined' || window.innerWidth > 1100) return;

    // Release focus on sticky footer button so iOS Safari does not cancel programmatic scroll
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    const startY = window.scrollY;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (wheelSectionEl) {
          wheelSectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });

        // iOS Safari fallback if momentum/focus still blocked smooth scroll
        setTimeout(() => {
          if (window.scrollY > 36 && window.scrollY >= startY - 8) {
            document.documentElement.scrollTop = 0;
            document.body.scrollTop = 0;
            window.scrollTo(0, 0);
          }
        }, 220);
      });
    });
  }

  function handleSpin(): void {
    winBanner = null;
    removeMode = false;
    activeFireNumbers = [];
    const res = engine.startSpin();
    if (!res.ok) {
      showToast(res.error);
    } else {
      voice.announceBetsClosed();
      scrollToWheel();
    }
  }

  function handleFireBlazeReveal(numbers: readonly FireBlazeNumber[]): void {
    activeFireNumbers = numbers;
    voice.announceFireBlaze(numbers);
  }

  function handleSpinComplete(): void {
    const res = engine.completeSpin();
    if (!res.ok) return;

    const outcome = res.outcome;
    activeFireNumbers = outcome.fireBlazeNumbers;
    voice.announceWinner(outcome.winningNumber);

    if (outcome.totalReturn > 0) {
      const isBig =
        outcome.fireBlazeHitMultiplier !== null ||
        outcome.totalReturn >= outcome.totalStake * 5 ||
        outcome.netProfit >= 500;
      sound.playWin(isBig);
      winBanner = {
        amount: outcome.totalReturn,
        profit: outcome.netProfit,
        winningNumber: outcome.winningNumber,
        color: outcome.color,
        fireMult: outcome.fireBlazeHitMultiplier,
        big: isBig,
      };
      if (winBannerTimer) clearTimeout(winBannerTimer);
      winBannerTimer = setTimeout(() => {
        winBanner = null;
      }, 4400);
    }
  }

  function handleRefill(): void {
    insufficientModalOpen = false;
    const res = engine.refillCredits(5000);
    if (res.ok) {
      sound.playChipPlace();
      showToast('Se recargaron $5.000 créditos virtuales.');
    }
  }

  function handleToggleMute(): void {
    muted = sound.toggleMute();
    voice.setMuted(muted);
  }

  function handleToggleVoice(): void {
    voiceEnabled = !voiceEnabled;
    voice.setEnabled(voiceEnabled);
    showToast(voiceEnabled ? '🎙 Voz de crupier activada.' : 'Voz de crupier desactivada.');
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

  function openDrawer(tab: 'bets' | 'stats' | 'favorites' | 'payouts'): void {
    drawerTab = tab;
    drawerOpen = true;
  }

  onMount(() => {
    favorites = loadFavorites();

    const splashTimer = setTimeout(() => {
      showSplash = false;
    }, 850);

    const clockInterval = setInterval(() => {
      liveClock = formatClock();
    }, 1000);

    const onFsChange = () => {
      isFullscreen = Boolean(document.fullscreenElement);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' && snap.canSpin && !drawerOpen && !insufficientModalOpen) {
        e.preventDefault();
        handleSpin();
      } else if ((e.key === 'z' || e.key === 'Z') && snap.canUndo && !drawerOpen) {
        handleUndo();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      } else if (e.key === 'Escape') {
        drawerOpen = false;
        insufficientModalOpen = false;
      }
    };

    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(splashTimer);
      clearInterval(clockInterval);
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  onDestroy(() => {
    unsubscribe();
    sound.destroy();
    voice.cancel();
    if (toastTimer) clearTimeout(toastTimer);
    if (winBannerTimer) clearTimeout(winBannerTimer);
  });

  const isSpinning = $derived(snap.phase === 'spinning');
  const recentHistory = $derived(snap.history.slice(0, 14));
</script>

<!-- Playtech-Inspired Brief Studio Splash Intro -->
{#if showSplash}
  <div class="splash-screen" aria-hidden="true">
    <div class="splash-frame">
      <span class="splash-eyebrow">LIVE STUDIO</span>
      <strong class="splash-brand">FIRE BLAZE</strong>
      <span class="splash-sub">0 · 00 ROULETTE</span>
    </div>
    <div class="splash-progress">
      <span class="splash-bar"></span>
    </div>
  </div>
{/if}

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
        <span class="tabular">DOBLE CERO (0 · 00) · {liveClock} · VIRTUAL</span>
      </div>
    </div>

    <div class="header-actions">
      <button
        type="button"
        class="util-btn"
        class:util-btn--fire={snap.fireBlazeEnabled}
        disabled={isSpinning}
        onclick={handleToggleFireBlaze}
        title="Activar/desactivar multiplicadores Fire Blaze"
      >
        🔥 {snap.fireBlazeEnabled ? 'Fire' : 'Clásica'}
      </button>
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
        class="util-btn util-btn--circle"
        onclick={() => openDrawer('stats')}
        title="Estadísticas y gráfica de ruleta"
        aria-label="Estadísticas"
      >
        📊
      </button>
      <button
        type="button"
        class="util-btn util-btn--circle"
        onclick={() => openDrawer('favorites')}
        title="Jugadas favoritas"
        aria-label="Favoritas"
      >
        ★
      </button>
      <button
        type="button"
        class="util-btn util-btn--circle"
        class:util-btn--fire={voiceEnabled}
        onclick={handleToggleVoice}
        title={voiceEnabled ? 'Desactivar voz de crupier' : 'Activar voz de crupier (ES)'}
        aria-label="Voz de crupier"
      >
        🎙
      </button>
      <button
        type="button"
        class="util-btn util-btn--circle"
        onclick={() => openDrawer('payouts')}
        title="Reglas y tabla de pagos"
        aria-label="Pagos y reglas"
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
        class="util-btn util-btn--circle hide-sm"
        onclick={handleToggleFullscreen}
        title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
        aria-label="Pantalla completa"
      >
        {isFullscreen ? '⤓' : '⤢'}
      </button>
    </div>
  </header>

  <!-- Main Live Studio Arena -->
  <main class="arena">
    <section class="arena-wheel" bind:this={wheelSectionEl}>
      <RouletteWheel
        pendingSpin={snap.pendingSpin}
        lastOutcome={snap.lastOutcome}
        {sound}
        onFireBlazeReveal={handleFireBlazeReveal}
        onSpinComplete={handleSpinComplete}
      />
    </section>

    <section class="arena-table">
      <BettingTable
        activeBets={snap.activeBets}
        lastOutcome={snap.lastOutcome}
        statistics={snap.statistics}
        {showMapStats}
        fireBlazeNumbers={activeFireNumbers}
        viewMode={tableViewMode}
        disabled={isSpinning}
        {removeMode}
        balance={snap.balance}
        selectedChip={snap.selectedChip}
        onSelectChip={handleSelectChip}
        onPlaceBet={handlePlaceBet}
        onPlaceNeighbors={handlePlaceNeighbors}
        onRemoveBet={handleRemoveBet}
        onToggleViewMode={() => (tableViewMode = tableViewMode === 'grid' ? 'racetrack' : 'grid')}
      />

      <!-- Live Broadcast Bottom History Strip (matching Playtech Live bottom bar) -->
      <div class="live-history-bar">
        <div class="history-left">
          <span class="live-mini-pill">LIVE</span>
          <div class="history-numbers" aria-label="Últimos números ganadores">
            {#if recentHistory.length === 0}
              <span class="ribbon-placeholder">38 casillas (0 · 00 · 1–36) · Esperando giro</span>
            {:else}
              {#each recentHistory as item, idx (item.spinId)}
                <span class="hist-slot">
                  <span
                    class="hist-num hist-num--{item.color} tabular"
                    class:hist-num--latest={idx === 0}
                    title="Giro #{item.spinId}: {item.winningNumber}"
                  >
                    {item.winningNumber}
                  </span>
                  {#if item.fireBlazeHitMultiplier}
                    <small class="hist-mult tabular">×{item.fireBlazeHitMultiplier}</small>
                  {/if}
                </span>
              {/each}
            {/if}
          </div>
        </div>

        <button
          type="button"
          class="racetrack-pill-btn"
          class:racetrack-pill-btn--active={tableViewMode === 'racetrack'}
          onclick={() => (tableViewMode = tableViewMode === 'grid' ? 'racetrack' : 'grid')}
          title="Alternar pista ovalada de vecinos"
          aria-label="Alternar vista de pista ovalada"
        >
          ⬭
        </button>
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
        {#if winBanner.fireMult}
          🔥 FIRE BLAZE ×{winBanner.fireMult}
        {:else if winBanner.big}
          GRAN PREMIO
        {:else}
          APUESTA GANADORA
        {/if}
      </span>
      <span class="win-banner__amount tabular">+${winBanner.amount.toLocaleString('es-ES')}</span>
      {#if winBanner.profit > 0}
        <span class="win-banner__sub tabular">
          Ganancia neta +${winBanner.profit.toLocaleString('es-ES')} créditos
        </span>
      {/if}
    </div>
  {/if}

  <!-- Playtech-Style Insufficient Balance Modal (0:38-0:40 in video) -->
  {#if insufficientModalOpen}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="modal-backdrop"
      onclick={(e) => { if (e.target === e.currentTarget) insufficientModalOpen = false; }}
    >
      <div class="balance-modal" role="dialog" aria-modal="true" aria-label="Saldo insuficiente">
        <span class="balance-modal__icon" aria-hidden="true">!</span>
        <p class="balance-modal__msg">
          No tiene saldo suficiente para esta apuesta. Recargue sus créditos virtuales gratuitos.
        </p>
        <div class="balance-modal__actions">
          <button
            type="button"
            class="modal-btn modal-btn--close"
            onclick={() => (insufficientModalOpen = false)}
          >
            Cerrar
          </button>
          <button type="button" class="modal-btn modal-btn--refill" onclick={handleRefill}>
            Recargar $5.000
          </button>
        </div>
      </div>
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
    {showMapStats}
    fireBlazeEnabled={snap.fireBlazeEnabled}
    {favorites}
    {isSpinning}
    onClose={() => (drawerOpen = false)}
    onRemoveBet={handleRemoveBet}
    onToggleMapStats={() => (showMapStats = !showMapStats)}
    onApplyFavorite={handleApplyFavorite}
    onSaveFavorite={handleSaveFavorite}
    onDeleteFavorite={handleDeleteFavorite}
  />
</div>

<style>
  /* Playtech Live Inspired Intro Splash */
  .splash-screen {
    position: fixed;
    inset: 0;
    z-index: 200;
    background: radial-gradient(circle at 50% 42%, #171b22 0%, #0a0b0e 72%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 24px;
    animation: splashFade 0.85s ease forwards;
    pointer-events: none;
  }

  .splash-frame {
    width: 148px;
    height: 148px;
    border-radius: 28px;
    border: 2.5px solid #22c55e;
    background: radial-gradient(circle, rgba(34, 197, 94, 0.16) 0%, rgba(10, 12, 16, 0.92) 72%);
    box-shadow:
      0 0 36px rgba(34, 197, 94, 0.45),
      inset 0 0 24px rgba(34, 197, 94, 0.25);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }

  .splash-eyebrow { font-size: 9px; letter-spacing: 0.22em; color: #86efac; font-weight: 700; }
  .splash-brand { font-family: var(--font-display); font-size: 19px; color: #ffffff; letter-spacing: 0.1em; }
  .splash-sub { font-size: 9.5px; color: var(--gold-bright); letter-spacing: 0.14em; }

  .splash-progress {
    width: 170px;
    height: 5px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.1);
    overflow: hidden;
  }

  .splash-bar {
    display: block;
    height: 100%;
    width: 100%;
    background: linear-gradient(90deg, #16a34a, #4ade80, #ffe28a);
    animation: splashLoad 0.72s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    transform-origin: left;
  }

  @keyframes splashLoad {
    from { transform: scaleX(0.05); }
    to { transform: scaleX(1); }
  }

  @keyframes splashFade {
    0%, 78% { opacity: 1; }
    100% { opacity: 0; }
  }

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

  .top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding: 8px 14px;
    border-radius: var(--radius-md);
    background: rgba(12, 9, 15, 0.9);
    border: 1px solid rgba(255, 206, 102, 0.2);
    backdrop-filter: blur(10px);
  }

  .brand { display: flex; align-items: center; gap: 10px; }

  .live-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 999px;
    background: linear-gradient(135deg, #16a34a, #0e6f31);
    color: #ffffff;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.14em;
    box-shadow: 0 0 12px rgba(22, 163, 74, 0.55);
  }

  .live-dot { width: 6px; height: 6px; border-radius: 50%; background: #ffffff; animation: pulseGold 1.2s ease-in-out infinite; }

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

  .brand-text span { font-size: 10px; letter-spacing: 0.08em; color: var(--text-muted); }

  .header-actions { display: flex; align-items: center; gap: 6px; }

  .util-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 11px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(255, 255, 255, 0.06);
    color: #ffffff;
    font-size: 11.5px;
    font-weight: 600;
    transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.14s ease;
  }

  .util-btn:hover:not(:disabled) {
    background: rgba(255, 206, 102, 0.18);
    border-color: var(--gold-main);
    transform: translateY(-1px);
  }

  .util-btn--fire {
    background: rgba(255, 118, 22, 0.22);
    border-color: #ff942e;
    color: #ffe39e;
  }

  .util-btn--circle { width: 33px; height: 33px; padding: 0; justify-content: center; font-size: 14px; }
  .util-btn--muted { opacity: 0.55; }

  .util-count {
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(255, 196, 62, 0.24);
    color: var(--gold-bright);
    font-size: 10.5px;
  }

  .arena {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(320px, 435px) 1fr;
    align-items: center;
    gap: 16px;
  }

  .arena-wheel { display: flex; align-items: center; justify-content: center; scroll-margin-top: 10px; }
  .arena-table { display: flex; flex-direction: column; gap: 8px; min-width: 0; }

  /* Live Bottom History Strip */
  .live-history-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 7px 12px;
    border-radius: var(--radius-md);
    background: rgba(9, 8, 13, 0.94);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .history-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1;
  }

  .live-mini-pill {
    flex-shrink: 0;
    padding: 2px 7px;
    border-radius: 999px;
    border: 1px solid #22c55e;
    color: #4ade80;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.1em;
  }

  .history-numbers {
    display: flex;
    align-items: center;
    gap: 10px;
    overflow-x: auto;
    padding: 2px 0;
  }

  .ribbon-placeholder { font-size: 11.5px; color: var(--text-dim); white-space: nowrap; }

  .hist-slot {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }

  .hist-num { font-size: 14px; font-weight: 800; line-height: 1; }
  .hist-num--red { color: #ff3626; }
  .hist-num--black { color: #ffffff; }
  .hist-num--green { color: #24d164; }

  .hist-num--latest {
    min-width: 28px;
    height: 28px;
    padding: 0 5px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #ffffff !important;
    border: 1.5px solid #ffe49c;
    box-shadow: 0 0 12px rgba(255, 200, 72, 0.45);
  }

  .hist-num--latest.hist-num--red { background: linear-gradient(145deg, #d62418, #7d0c08); }
  .hist-num--latest.hist-num--black { background: linear-gradient(145deg, #272b36, #0d0f14); }
  .hist-num--latest.hist-num--green { background: linear-gradient(145deg, #16a34a, #095826); }

  .hist-mult {
    padding: 0 4px;
    border-radius: 3px;
    background: linear-gradient(180deg, #f59e0b, #b45309);
    color: #160902;
    font-size: 8.5px;
    font-weight: 800;
    line-height: 1.25;
  }

  .racetrack-pill-btn {
    flex-shrink: 0;
    width: 34px;
    height: 28px;
    border-radius: 999px;
    border: 1.5px solid rgba(255, 255, 255, 0.45);
    background: rgba(255, 255, 255, 0.06);
    color: #ffffff;
    font-size: 15px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .racetrack-pill-btn--active {
    border-color: var(--gold-bright);
    background: rgba(255, 198, 62, 0.24);
    color: var(--gold-bright);
  }

  /* Win Celebration Overlay */
  .win-banner {
    position: fixed;
    top: 84px;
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
    box-shadow: 0 22px 60px rgba(0, 0, 0, 0.85), 0 0 46px rgba(255, 168, 42, 0.45);
    pointer-events: none;
    animation: fadeSlideUp 0.28s ease-out;
  }

  .win-banner--big {
    border-width: 2px;
    box-shadow: 0 24px 70px rgba(0, 0, 0, 0.9), 0 0 65px rgba(255, 145, 32, 0.68);
  }

  .win-banner__rays {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 340px;
    height: 340px;
    background: repeating-conic-gradient(from 0deg, rgba(255, 212, 92, 0.14) 0deg 12deg, transparent 12deg 24deg);
    animation: spinSlow 14s linear infinite;
    z-index: 0;
  }

  .win-banner__badge, .win-banner__eyebrow, .win-banner__amount, .win-banner__sub { position: relative; z-index: 1; }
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
  }
  .win-banner__badge--red { background: #dc2626; }
  .win-banner__badge--black { background: #1c202a; }
  .win-banner__badge--green { background: #16a34a; }
  .win-banner__eyebrow { font-family: var(--font-display); font-size: 11px; letter-spacing: 0.16em; color: var(--gold-bright); }
  .win-banner__amount { font-size: 32px; font-weight: 800; color: #ffffff; text-shadow: 0 0 18px rgba(255, 206, 86, 0.65); line-height: 1.05; }
  .win-banner__sub { font-size: 11.5px; color: #6ee7b7; font-weight: 600; }

  /* Playtech-Style Insufficient Balance Modal */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 150;
    background: rgba(0, 0, 0, 0.72);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .balance-modal {
    width: min(330px, 100%);
    padding: 22px 20px 18px;
    border-radius: 16px;
    background: rgba(24, 24, 28, 0.96);
    border: 1px solid rgba(255, 255, 255, 0.14);
    box-shadow: 0 22px 55px rgba(0, 0, 0, 0.85);
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 14px;
    animation: fadeSlideUp 0.2s ease-out;
  }

  .balance-modal__icon {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 2.5px solid #facc15;
    color: #facc15;
    font-size: 24px;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .balance-modal__msg { margin: 0; font-size: 13.5px; line-height: 1.45; color: #f3f4f6; }

  .balance-modal__actions { display: flex; gap: 10px; width: 100%; }

  .modal-btn {
    flex: 1;
    padding: 10px 12px;
    border-radius: 10px;
    border: none;
    font-size: 13px;
    font-weight: 700;
  }

  .modal-btn--close { background: #3f3f46; color: #ffffff; }
  .modal-btn--refill { background: linear-gradient(135deg, #22c55e, #15803d); color: #ffffff; }

  .toast {
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 120;
    padding: 9px 16px;
    border-radius: 999px;
    background: rgba(24, 12, 14, 0.96);
    border: 1px solid var(--gold-main);
    color: #ffffff;
    font-size: 12px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.72);
    animation: fadeSlideUp 0.2s ease-out;
  }

  @media (max-width: 1100px) {
    .arena { grid-template-columns: 1fr; gap: 12px; }
  }

  @media (max-width: 768px) {
    .salon-shell {
      padding: calc(8px + env(safe-area-inset-top, 0px)) 8px 0;
      gap: 8px;
    }

    .top-bar { padding: 7px 9px; gap: 6px; }
    .brand { gap: 7px; min-width: 0; }
    .brand-text h1 { font-size: 12.5px; letter-spacing: 0.1em; }
    .brand-text span { font-size: 8.5px; letter-spacing: 0.04em; }

    .header-actions { width: 100%; justify-content: space-between; gap: 4px; }
    .util-btn { padding: 5px 8px; font-size: 10.5px; }
    .util-btn--circle { width: 30px; height: 30px; font-size: 13px; }
    .hide-sm { display: none; }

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
