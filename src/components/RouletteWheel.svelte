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
  import { getPocketLocalAngle, isZeroPocket } from '../engine/wheelLayout';
  import type { PendingSpin, SpinOutcome } from '../engine/types';
  import type { SoundEngine } from '../audio/SoundEngine';

  interface Props {
    pendingSpin: PendingSpin | null;
    lastOutcome: SpinOutcome | null;
    sound: SoundEngine;
    onSpinComplete: () => void;
  }

  let { pendingSpin, lastOutcome, sound, onSpinComplete }: Props = $props();

  let containerEl: HTMLDivElement | null = $state(null);
  let canvasEl: HTMLCanvasElement | null = $state(null);
  let cameraZoom = $state(false);
  let bannerText = $state<string | null>(null);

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
  let ballTrail: { angle: number; radius: number }[] = [];

  $effect(() => {
    if (pendingSpin && pendingSpin.spinId !== activeSpinId) {
      activeSpinId = pendingSpin.spinId;
      spinCompletedEmitted = false;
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
      const rect = containerEl.getBoundingClientRect();
      const targetSize = Math.floor(Math.min(rect.width, rect.height || rect.width));
      if (targetSize > 0) {
        renderer.resize(targetSize, window.devicePixelRatio || 1);
      }
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(containerEl);

    const tick = (now: number) => {
      const dt = lastTimestamp === 0 ? 0.016 : Math.min(0.05, (now - lastTimestamp) / 1000);
      lastTimestamp = now;
      const timeSec = now / 1000;

      let frame: WheelFrameState;

      if (activeTrajectory) {
        const elapsedSec = (now - spinStartTime) / 1000;
        frame = evaluateSpinFrame(activeTrajectory, elapsedSec);
        idleWheelAngle = frame.wheelAngle;

        // Track comet motion trail while ball is airborne/rolling
        if (!frame.settled) {
          ballTrail.push({ angle: frame.ballAngle, radius: frame.ballRadius });
          if (ballTrail.length > 15) ballTrail.shift();
        } else if (ballTrail.length > 0) {
          ballTrail = [];
        }

        // Dramatic studio close-up zoom during the ball drop into pockets
        const shouldZoom = frame.progress > 0.44 && frame.progress < 0.96;
        if (shouldZoom !== cameraZoom) {
          cameraZoom = shouldZoom;
        }
        if (frame.progress > 0.36 && bannerText !== null) {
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
      sound.stopBallRoll();
    };
  });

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
      <div class="studio-screen">
        <div class="studio-logo">
          <span class="studio-logo__eyebrow">LIVE STUDIO · 0 &amp; 00</span>
          <span class="studio-logo__title">FIRE BLAZE ROULETTE</span>
        </div>
      </div>
    </div>
    <!-- Subtle Rising Studio Embers -->
    <span class="ember ember--1"></span>
    <span class="ember ember--2"></span>
    <span class="ember ember--3"></span>
    <span class="ember ember--4"></span>
    <span class="ember ember--5"></span>
    <span class="ember ember--6"></span>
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
            +{lastOutcome.totalReturn.toLocaleString('es-ES')}
          </div>
        {/if}
      </div>
    {:else}
      <div class="status-pill">
        <span>HAGAN SUS APUESTAS · DOBLE CERO (0 · 00)</span>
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
    gap: 12px;
    width: 100%;
    padding: 18px 16px 14px;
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
      0 0 36px rgba(230, 62, 22, 0.25);
  }

  /* Studio Arch Backdrop matching Fire Blaze Live TV Stage */
  .studio-backdrop {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }

  .studio-arch {
    position: absolute;
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
    width: 90%;
    height: 56%;
    border-radius: 34px;
    padding: 4px;
    background: linear-gradient(135deg, #ffce66 0%, #c82210 48%, #ffaa38 100%);
    opacity: 0.72;
    box-shadow: 0 0 32px rgba(255, 118, 32, 0.35);
  }

  .studio-screen {
    width: 100%;
    height: 100%;
    border-radius: 30px;
    background:
      radial-gradient(ellipse at 50% 35%, #2244a8 0%, #101e59 55%, #080d29 100%);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 10px;
    box-shadow: inset 0 0 36px rgba(0, 0, 0, 0.65);
  }

  .studio-logo {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    text-align: center;
  }

  .studio-logo__eyebrow {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.22em;
    color: #ffe294;
    text-shadow: 0 0 8px rgba(255, 198, 72, 0.7);
  }

  .studio-logo__title {
    font-family: var(--font-display);
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.14em;
    background: linear-gradient(180deg, #fff6d2 0%, #ffb636 52%, #ff5a1f 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.8));
  }

  /* Subtle floating warm embers */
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

  .studio-stage--spinning .ember {
    animation-duration: 2.4s;
  }

  .wheel-pedestal {
    position: relative;
    z-index: 2;
    margin-top: 28px;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.9s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .wheel-pedestal--zoom {
    transform: scale(1.065);
  }

  .wheel-canvas-wrap {
    position: relative;
    width: min(100%, 392px);
    aspect-ratio: 1 / 1;
    display: flex;
    align-items: center;
    justify-content: center;
    filter: drop-shadow(0 22px 36px rgba(0, 0, 0, 0.82));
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
    padding: 9px 22px;
    border-radius: 8px;
    background: rgba(6, 7, 12, 0.84);
    border-top: 1px solid rgba(255, 214, 120, 0.55);
    border-bottom: 1px solid rgba(255, 214, 120, 0.55);
    backdrop-filter: blur(8px);
    text-align: center;
    white-space: nowrap;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.72);
    animation: fadeSlideUp 0.25s ease-out;
  }

  .broadcast-banner span {
    font-family: var(--font-sans);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: #ffffff;
    text-shadow: 0 1px 6px rgba(0, 0, 0, 0.9);
  }

  .wheel-status-bar {
    position: relative;
    z-index: 2;
    min-height: 48px;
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
    font-size: 10.5px;
    letter-spacing: 0.13em;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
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
    gap: 12px;
    padding: 6px 14px 6px 8px;
    border-radius: 999px;
    background: rgba(12, 10, 14, 0.92);
    border: 1px solid rgba(255, 206, 102, 0.48);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
    animation: fadeSlideUp 0.28s ease-out;
  }

  .result-badge {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-family: var(--font-sans);
    font-size: 17px;
    font-weight: 800;
    color: #ffffff;
    border: 2px solid #f7cf6a;
    box-shadow: 0 0 14px rgba(247, 207, 106, 0.35);
  }

  .result-badge--red {
    background: linear-gradient(145deg, #e12620, #8a100c);
  }

  .result-badge--black {
    background: linear-gradient(145deg, #272b36, #0d0f14);
  }

  .result-badge--green {
    background: linear-gradient(145deg, #16a34a, #085726);
  }

  .result-meta {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .result-title {
    font-family: var(--font-display);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.1em;
    color: #ffffff;
  }

  .result-sub {
    font-size: 11px;
    color: var(--text-muted);
  }

  .result-win {
    margin-left: 6px;
    padding: 4px 11px;
    border-radius: 999px;
    background: linear-gradient(135deg, #ffe07d, #e08d1e);
    color: #1a0d02;
    font-size: 12.5px;
    font-weight: 800;
    box-shadow: 0 0 14px rgba(255, 196, 62, 0.45);
  }

  @keyframes riseEmber {
    0% {
      transform: translateY(0) scale(0.6);
      opacity: 0;
    }
    20% {
      opacity: 0.75;
    }
    100% {
      transform: translateY(-290px) translateX(14px) scale(0.2);
      opacity: 0;
    }
  }

  @media (max-width: 1080px) {
    .wheel-canvas-wrap {
      width: min(82vw, 330px);
    }
  }

  @media (max-width: 640px) {
    .studio-stage {
      padding: 12px 10px 10px;
    }

    .wheel-pedestal {
      margin-top: 22px;
    }

    .wheel-canvas-wrap {
      width: min(84vw, 282px);
    }
  }
</style>
