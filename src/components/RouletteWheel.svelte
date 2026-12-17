<script lang="ts">
  import { onMount } from 'svelte';
  import {
    collectPhysicsEvents,
    createSpinTrajectory,
    evaluateSpinFrame,
    IDLE_WHEEL_SPEED,
    WHEEL_GEOMETRY,
    type SpinTrajectory,
    type WheelFrameState,
  } from '../animation/wheelPhysics';
  import { WheelRenderer } from '../canvas/WheelRenderer';
  import { getImmediateNeighbors, getPocketColor, getPocketLocalAngle, isZeroPocket } from '../engine/wheelLayout';
  import type { FireBlazeNumber, PendingSpin, SpinOutcome } from '../engine/types';
  import type { SoundEngine } from '../audio/SoundEngine';

  interface Props {
    pendingSpin: PendingSpin | null;
    lastOutcome: SpinOutcome | null;
    sound: SoundEngine;
    onFireBlazeReveal?: (numbers: readonly FireBlazeNumber[]) => void;
    onSpinComplete: () => void;
  }

  let { pendingSpin, lastOutcome, sound, onFireBlazeReveal, onSpinComplete }: Props = $props();

  let containerEl: HTMLDivElement | null = $state(null);
  let canvasEl: HTMLCanvasElement | null = $state(null);
  let cameraZoom = $state(false);
  let bannerText = $state<string | null>(null);
  let revealedFireNumbers = $state<readonly FireBlazeNumber[]>([]);

  // Imperative animation state (outside Svelte reactivity for 60-120fps)
  let renderer: WheelRenderer | null = null;
  let rafId = 0;
  let lastTimestamp = 0;
  let idleWheelAngle = 0;
  let activeTrajectory: SpinTrajectory | null = null;
  let activeSpinId: number | null = null;
  let spinStartTime = 0;
  let prevProgress = 0;
  let settledPocketIndex: number | null = null;
  let highlightAlpha = 0;
  let spinCompletedEmitted = false;
  let fireRevealEmitted = false;
  let currentSpinFireNumbers: readonly FireBlazeNumber[] = [];
  let ballTrail: { angle: number; radius: number }[] = [];

  $effect(() => {
    if (pendingSpin && pendingSpin.spinId !== activeSpinId) {
      activeSpinId = pendingSpin.spinId;
      spinCompletedEmitted = false;
      fireRevealEmitted = false;
      currentSpinFireNumbers = pendingSpin.fireBlazeNumbers;
      revealedFireNumbers = [];
      settledPocketIndex = null;
      highlightAlpha = 0;
      prevProgress = 0;
      ballTrail = [];
      cameraZoom = false;
      bannerText = 'SE CIERRAN LAS APUESTAS.';
      activeTrajectory = createSpinTrajectory(
        idleWheelAngle,
        pendingSpin.pocketIndex,
        Math.random(),
        Math.random(),
      );
      spinStartTime = performance.now();
      sound.startBallRoll();
    }
  });

  onMount(() => {
    if (!canvasEl || !containerEl) return;
    renderer = new WheelRenderer(canvasEl);

    const updateSize = () => {
      if (!containerEl || !renderer) return;
      // Use clientWidth (untransformed CSS layout width) so CSS scale zoom NEVER triggers canvas reallocations
      const targetSize = Math.floor(containerEl.clientWidth);
      if (targetSize > 0) {
        renderer.resize(targetSize, window.devicePixelRatio || 1);
      }
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(containerEl);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        updateSize();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const tick = (now: number) => {
      const dt = lastTimestamp === 0 ? 0.016 : Math.min(0.05, (now - lastTimestamp) / 1000);
      lastTimestamp = now;
      const timeSec = now / 1000;

      let frame: WheelFrameState;

      if (activeTrajectory) {
        const elapsedSec = (now - spinStartTime) / 1000;
        frame = evaluateSpinFrame(activeTrajectory, elapsedSec);
        idleWheelAngle = frame.wheelAngle;

        if (!frame.settled) {
          ballTrail.push({ angle: frame.ballAngle, radius: frame.ballRadius });
          if (ballTrail.length > 15) ballTrail.shift();
        } else if (ballTrail.length > 0) {
          ballTrail = [];
        }

        // Dramatic Fire Blaze numbers ignition mid-spin (just like 0:11-0:15 in video)
        if (!fireRevealEmitted && frame.progress >= 0.22 && currentSpinFireNumbers.length > 0) {
          fireRevealEmitted = true;
          revealedFireNumbers = currentSpinFireNumbers;
          onFireBlazeReveal?.(currentSpinFireNumbers);
        }

        // Dramatic studio close-up zoom during the ball drop into pockets
        const shouldZoom = frame.progress > 0.44 && frame.progress < 0.96;
        if (shouldZoom !== cameraZoom) {
          cameraZoom = shouldZoom;
        }
        if (frame.progress > 0.32 && bannerText !== null) {
          bannerText = null;
        }

        const events = collectPhysicsEvents(activeTrajectory, prevProgress, frame.progress);
        for (const ev of events) {
          if (ev === 'deflector') {
            sound.playDeflectorHit();
            renderer?.emitImpact(frame.ballAngle, frame.ballRadius, 'deflector');
          } else if (ev === 'fret') {
            sound.playFretBounce(1 - frame.progress * 0.45);
          } else if (ev === 'settle') {
            sound.playPocketSettle();
            renderer?.emitImpact(frame.ballAngle, frame.ballRadius, 'settle');
          }
        }
        prevProgress = frame.progress;

        if (!frame.settled) {
          sound.updateBallRoll(frame.ballSpeedNormalized);
        } else {
          settledPocketIndex = activeTrajectory.targetPocketIndex;
          highlightAlpha = Math.min(1, highlightAlpha + dt * 3.8);
        }

        if (frame.progress >= 1 && !spinCompletedEmitted) {
          spinCompletedEmitted = true;
          settledPocketIndex = activeTrajectory.targetPocketIndex;
          activeTrajectory = null;
          cameraZoom = false;
          sound.stopBallRoll();
          onSpinComplete();
        }
      } else {
        idleWheelAngle += IDLE_WHEEL_SPEED * dt;
        const hasBall = settledPocketIndex !== null;
        if (hasBall) {
          highlightAlpha = Math.min(1, highlightAlpha + dt * 2.5);
        }
        frame = {
          wheelAngle: idleWheelAngle,
          ballAngle:
            settledPocketIndex !== null
              ? idleWheelAngle + getPocketLocalAngle(settledPocketIndex)
              : 0,
          ballRadius: WHEEL_GEOMETRY.pocketWellRadius,
          ballHeight: 0,
          ballSpeedNormalized: 0,
          settled: hasBall,
          progress: 1,
        };
      }

      renderer?.render(frame, {
        winningPocketIndex: settledPocketIndex,
        highlightAlpha,
        showBall: activeTrajectory !== null || settledPocketIndex !== null,
        isSpinning: activeTrajectory !== null,
        timeSec,
        ballTrail,
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      sound.stopBallRoll();
    };
  });

  const displayFireNumbers = $derived(
    pendingSpin ? revealedFireNumbers : (lastOutcome?.fireBlazeNumbers ?? []),
  );

  const winNeighbors = $derived(
    !pendingSpin && lastOutcome ? getImmediateNeighbors(lastOutcome.winningNumber) : null,
  );

  const outcomeProps = $derived.by(() => {
    if (!lastOutcome) return null;
    const n = lastOutcome.winningNumber;
    if (isZeroPocket(n)) return n === '00' ? 'Doble Cero · Verde' : 'Cero · Verde';
    const num = n as number;
    const parity = num % 2 === 0 ? 'Par' : 'Impar';
    const range = num <= 18 ? '1-18' : '19-36';
    return `${parity} · ${range}`;
  });
</script>

<div class="studio-stage" class:studio-stage--spinning={pendingSpin !== null}>
  <!-- Illuminated Live TV Studio Arch Backdrop -->
  <div class="studio-backdrop" aria-hidden="true">
    <div class="studio-arch">
      <div class="studio-screen" class:studio-screen--fire={displayFireNumbers.length > 0 && pendingSpin !== null}></div>
    </div>
    <!-- Floating Studio Embers -->
    <span class="ember ember--1"></span>
    <span class="ember ember--2"></span>
    <span class="ember ember--3"></span>
    <span class="ember ember--4"></span>
    <span class="ember ember--5"></span>
    <span class="ember ember--6"></span>
  </div>

  <!-- Foreground Studio Marquee / Fire Blaze Numbers (Always in Front, Never Covered by Wheel) -->
  <div class="studio-marquee">
    {#if displayFireNumbers.length > 0}
      <div class="fire-screen-reveal">
        <span class="fire-screen-eyebrow">🔥 NÚMEROS EN LLAMAS</span>
        <div class="fire-cards">
          {#each displayFireNumbers as fb}
            <span class="fire-card tabular">
              <strong>{fb.number}</strong>
              <small>×{fb.multiplier}</small>
            </span>
          {/each}
        </div>
      </div>
    {:else}
      <div class="studio-logo">
        <span class="studio-logo__eyebrow">LIVE STUDIO · 0 &amp; 00</span>
        <span class="studio-logo__title">MEGA FIRE BLAZE</span>
      </div>
    {/if}
  </div>

  <!-- Wheel Pedestal & Canvas with Camera Zoom Drama -->
  <div class="wheel-pedestal" class:wheel-pedestal--zoom={cameraZoom}>
    <div class="wheel-canvas-wrap" bind:this={containerEl}>
      <canvas bind:this={canvasEl} aria-label="Ruleta Americana Doble Cero de 38 casillas"></canvas>
    </div>

    <!-- Cinematic Broadcast Overlay Banner ("SE CIERRAN LAS APUESTAS.") -->
    {#if bannerText}
      <div class="broadcast-banner" role="status">
        <span>{bannerText}</span>
      </div>
    {/if}

    <!-- Iconic Playtech Live 3-Pocket Winning Zoom Badge (e.g. 19 | [31] | 18) -->
    {#if !pendingSpin && lastOutcome && winNeighbors}
      <div class="neighbors-zoom-strip" aria-label="Número ganador y vecinos en cilindro">
        <span class="nz-side nz-side--{getPocketColor(winNeighbors.left)} tabular">{winNeighbors.left}</span>
        <span class="nz-center nz-center--{lastOutcome.color} tabular">
          {lastOutcome.winningNumber}
          {#if lastOutcome.fireBlazeHitMultiplier}
            <small class="nz-fire-tag">×{lastOutcome.fireBlazeHitMultiplier}</small>
          {/if}
        </span>
        <span class="nz-side nz-side--{getPocketColor(winNeighbors.right)} tabular">{winNeighbors.right}</span>
      </div>
    {/if}
  </div>

  <!-- Live Status / Winning Number Medallion -->
  <div class="wheel-status-bar">
    {#if pendingSpin}
      <div class="status-pill status-pill--spinning">
        <span class="status-dot"></span>
        <span>BOLA EN JUEGO · NO VA MÁS</span>
      </div>
    {:else if lastOutcome}
      <div class="result-callout">
        <span class="result-badge result-badge--{lastOutcome.color} tabular">
          {lastOutcome.winningNumber}
        </span>
        <div class="result-meta">
          <span class="result-title">
            {#if lastOutcome.color === 'red'}
              ROJO {lastOutcome.winningNumber}
            {:else if lastOutcome.color === 'black'}
              NEGRO {lastOutcome.winningNumber}
            {:else}
              VERDE {lastOutcome.winningNumber}
            {/if}
          </span>
          <span class="result-sub">{outcomeProps}</span>
        </div>
        {#if lastOutcome.totalReturn > 0}
          <div class="result-win tabular">
            +${lastOutcome.totalReturn.toLocaleString('es-ES')}
          </div>
        {/if}
      </div>
    {:else}
      <div class="status-pill">
        <span>HAGA SUS APUESTAS · DOBLE CERO (0 · 00)</span>
      </div>
    {/if}
  </div>
</div>

<style>
  .studio-stage {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: 100%;
    padding: 16px 14px 12px;
    border-radius: var(--radius-lg);
    overflow: hidden;
    background: radial-gradient(ellipse at 50% 20%, #3a0d0a 0%, #160506 58%, #090305 100%);
    border: 1px solid rgba(255, 198, 92, 0.28);
    box-shadow:
      0 20px 55px rgba(0, 0, 0, 0.78),
      inset 0 1px 0 rgba(255, 224, 150, 0.22);
  }

  .studio-stage--spinning {
    border-color: rgba(255, 136, 48, 0.65);
    box-shadow:
      0 20px 60px rgba(0, 0, 0, 0.85),
      0 0 36px rgba(230, 62, 22, 0.28);
  }

  .studio-backdrop {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }

  .studio-arch {
    position: absolute;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    width: 92%;
    height: 54%;
    border-radius: 30px;
    padding: 3.5px;
    background: linear-gradient(135deg, #ffce66 0%, #c82210 48%, #ffaa38 100%);
    opacity: 0.8;
    box-shadow: 0 0 32px rgba(255, 118, 32, 0.35);
  }

  .studio-screen {
    width: 100%;
    height: 100%;
    border-radius: 26px;
    background: radial-gradient(ellipse at 50% 35%, #2244a8 0%, #101e59 55%, #080d29 100%);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 8px;
    box-shadow: inset 0 0 36px rgba(0, 0, 0, 0.65);
    transition: background 0.4s ease;
  }

  .studio-screen--fire {
    background: radial-gradient(ellipse at 50% 25%, #b84210 0%, #2a1038 58%, #0a0b22 100%);
  }

  .studio-marquee {
    position: relative;
    z-index: 6;
    min-height: 54px;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 4px 8px 0;
  }

  .studio-logo {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    text-align: center;
  }

  .studio-logo__eyebrow {
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.22em;
    color: #ffe294;
  }

  .studio-logo__title {
    font-family: var(--font-display);
    font-size: 13.5px;
    font-weight: 700;
    letter-spacing: 0.14em;
    background: linear-gradient(180deg, #fff6d2 0%, #ffb636 52%, #ff5a1f 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }

  /* Dramatic Fire Blaze Numbers Reveal */
  .fire-screen-reveal {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    animation: fadeSlideUp 0.3s ease-out;
  }

  .fire-screen-eyebrow {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.18em;
    color: #ffe699;
    text-shadow: 0 0 10px rgba(255, 130, 24, 0.9);
  }

  .fire-cards {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .fire-card {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-width: 34px;
    padding: 2px 6px;
    border-radius: 6px;
    background: linear-gradient(180deg, #ff9924 0%, #b52408 100%);
    border: 1.5px solid #fff0a8;
    box-shadow: 0 0 16px rgba(255, 132, 24, 0.85);
    line-height: 1.05;
  }

  .fire-card strong {
    font-size: 13px;
    font-weight: 800;
    color: #ffffff;
  }

  .fire-card small {
    font-size: 8.5px;
    font-weight: 700;
    color: #fff3b0;
  }

  .ember {
    position: absolute;
    bottom: -10px;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: radial-gradient(circle, #fff5c0 0%, #ff8a24 65%, transparent 100%);
    opacity: 0;
    animation: riseEmber 4.8s ease-in infinite;
  }

  .ember--1 { left: 14%; animation-delay: 0s; }
  .ember--2 { left: 28%; animation-delay: 1.1s; width: 3px; height: 3px; }
  .ember--3 { left: 46%; animation-delay: 2.3s; }
  .ember--4 { left: 64%; animation-delay: 0.6s; width: 5px; height: 5px; }
  .ember--5 { left: 79%; animation-delay: 1.8s; width: 3px; height: 3px; }
  .ember--6 { left: 89%; animation-delay: 3.1s; }
  .studio-stage--spinning .ember { animation-duration: 2.2s; }

  .wheel-pedestal {
    position: relative;
    z-index: 3;
    margin-top: 2px;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.9s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .wheel-pedestal--zoom {
    transform: scale(1.045);
  }

  .wheel-canvas-wrap {
    position: relative;
    width: min(100%, 376px);
    aspect-ratio: 1 / 1;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 22px 42px rgba(0, 0, 0, 0.85);
  }

  canvas {
    display: block;
    border-radius: 50%;
  }

  .broadcast-banner {
    position: absolute;
    top: 22%;
    left: 50%;
    transform: translateX(-50%);
    z-index: 6;
    padding: 8px 20px;
    border-radius: 8px;
    background: rgba(6, 7, 12, 0.86);
    border-top: 1px solid rgba(255, 214, 120, 0.55);
    border-bottom: 1px solid rgba(255, 214, 120, 0.55);
    backdrop-filter: blur(8px);
    white-space: nowrap;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.72);
    animation: fadeSlideUp 0.25s ease-out;
  }

  .broadcast-banner span {
    font-size: 12.5px;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: #ffffff;
  }

  /* Iconic 3-pocket Winning Zoom Overlay (19 | [31] | 18) */
  .neighbors-zoom-strip {
    position: absolute;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 7;
    display: flex;
    align-items: center;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid rgba(255, 224, 130, 0.55);
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.8);
    animation: fadeSlideUp 0.28s ease-out;
  }

  .nz-side {
    min-width: 36px;
    height: 36px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    font-weight: 700;
    color: rgba(255, 255, 255, 0.85);
    opacity: 0.88;
  }

  .nz-center {
    min-width: 48px;
    height: 40px;
    padding: 0 8px;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-size: 20px;
    font-weight: 800;
    color: #ffffff;
    border-left: 1.5px solid #ffe49c;
    border-right: 1.5px solid #ffe49c;
    line-height: 1;
  }

  .nz-fire-tag {
    font-size: 9px;
    color: #ffe284;
    font-weight: 800;
  }

  .nz-side--red, .nz-center--red { background: #b91c1c; }
  .nz-side--black, .nz-center--black { background: #181b24; }
  .nz-side--green, .nz-center--green { background: #15803d; }

  .wheel-status-bar {
    position: relative;
    z-index: 2;
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
  }

  .status-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 7px 16px;
    border-radius: 999px;
    background: rgba(10, 9, 14, 0.84);
    border: 1px solid rgba(255, 206, 102, 0.35);
    color: #ffe299;
    font-family: var(--font-display);
    font-size: 10px;
    letter-spacing: 0.13em;
  }

  .status-pill--spinning {
    border-color: #ff8c38;
    background: rgba(42, 12, 6, 0.92);
    color: #ffd599;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #ff6b2b;
    box-shadow: 0 0 12px #ff8533;
    animation: pulseGold 0.75s ease-in-out infinite;
  }

  .result-callout {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 5px 12px 5px 6px;
    border-radius: 999px;
    background: rgba(12, 10, 14, 0.92);
    border: 1px solid rgba(255, 206, 102, 0.48);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
    animation: fadeSlideUp 0.28s ease-out;
  }

  .result-badge {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    font-weight: 800;
    color: #ffffff;
    border: 2px solid #f7cf6a;
  }

  .result-badge--red { background: linear-gradient(145deg, #e12620, #8a100c); }
  .result-badge--black { background: linear-gradient(145deg, #272b36, #0d0f14); }
  .result-badge--green { background: linear-gradient(145deg, #16a34a, #085726); }

  .result-meta { display: flex; flex-direction: column; gap: 1px; }
  .result-title { font-family: var(--font-display); font-size: 11.5px; font-weight: 700; letter-spacing: 0.09em; color: #ffffff; }
  .result-sub { font-size: 10.5px; color: var(--text-muted); }

  .result-win {
    margin-left: 4px;
    padding: 4px 10px;
    border-radius: 999px;
    background: linear-gradient(135deg, #ffe07d, #e08d1e);
    color: #1a0d02;
    font-size: 12px;
    font-weight: 800;
  }

  @keyframes riseEmber {
    0% { transform: translateY(0) scale(0.6); opacity: 0; }
    20% { opacity: 0.75; }
    100% { transform: translateY(-280px) translateX(14px) scale(0.2); opacity: 0; }
  }

  @media (max-width: 1080px) {
    .wheel-canvas-wrap { width: min(76vw, 310px); }
  }

  @media (max-width: 640px) {
    .studio-stage { padding: 10px 8px 8px; gap: 6px; }
    .studio-marquee { min-height: 50px; padding-top: 2px; }
    .wheel-pedestal { margin-top: 2px; }
    .wheel-canvas-wrap { width: min(72vw, 250px); }
  }
</style>
