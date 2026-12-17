import {
  AMERICAN_WHEEL_SEQUENCE,
  getPocketColor,
  getPocketLocalAngle,
  POCKET_ARC,
  POCKET_COUNT,
} from '../engine/wheelLayout';
import { WHEEL_GEOMETRY, type WheelFrameState } from '../animation/wheelPhysics';

export interface WheelRenderOptions {
  readonly winningPocketIndex: number | null;
  readonly highlightAlpha: number; // 0..1 golden winning pocket glow
  readonly showBall: boolean;
  readonly isSpinning: boolean;
  readonly timeSec: number;
  readonly ballTrail: readonly { angle: number; radius: number }[];
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hue: string;
}

interface ImpactRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface PrecomputedPocket {
  readonly label: string;
  readonly color: 'green' | 'red' | 'black';
  readonly centerAngle: number;
  readonly startAngle: number;
  readonly endAngle: number;
  readonly divCos: number;
  readonly divSin: number;
}

interface CachedPalette {
  readonly shellGrad: CanvasGradient;
  readonly trackGrooveGrad: CanvasGradient;
  readonly apronGrad: CanvasGradient;
  readonly coneGrad: CanvasGradient;
  readonly hubGrad: CanvasGradient;
  readonly capGrad: CanvasGradient;
  readonly sheenGrad: CanvasGradient;
  readonly outerSector: Record<'green' | 'red' | 'black', CanvasGradient>;
  readonly wellSector: Record<'green' | 'red' | 'black', CanvasGradient>;
  readonly deflectorGrad: CanvasGradient;
  readonly armGrad: CanvasGradient;
  readonly embGrad: CanvasGradient;
}

const PRECOMPUTED_POCKETS: readonly PrecomputedPocket[] = AMERICAN_WHEEL_SEQUENCE.map((num, i) => {
  const centerAngle = getPocketLocalAngle(i);
  const startAngle = centerAngle - POCKET_ARC / 2;
  const endAngle = centerAngle + POCKET_ARC / 2;
  return {
    label: String(num),
    color: getPocketColor(num),
    centerAngle,
    startAngle,
    endAngle,
    divCos: Math.cos(startAngle),
    divSin: Math.sin(startAngle),
  };
});

/**
 * High-DPI Canvas 2D Live Studio Double-Zero (0 & 00) Roulette Renderer.
 * Renders directly onto the single live DOM canvas using pre-cached gradients and
 * precomputed trigonometry — eliminating detached offscreen canvases so iOS Safari
 * can NEVER evict or blank out the wheel backing store under memory pressure or CSS zoom.
 */
export class WheelRenderer {
  private ctx: CanvasRenderingContext2D;
  private cssSize = 0;
  private dpr = 1;
  private palette: CachedPalette | null = null;

  private sparks: SparkParticle[] = [];
  private ripples: ImpactRipple[] = [];
  private lastTickTime = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context for roulette wheel');
    }
    this.ctx = context;
  }

  resize(cssSize: number, dpr: number = window.devicePixelRatio || 1): void {
    const safeSize = Math.max(200, Math.round(cssSize));
    // Cap DPR at 2 to stay sharp on Retina while keeping mobile GPU usage minimal
    const safeDpr = Math.min(Math.max(1, dpr), 2);
    if (safeSize === this.cssSize && safeDpr === this.dpr && this.palette) {
      return;
    }

    this.cssSize = safeSize;
    this.dpr = safeDpr;

    this.canvas.width = Math.round(safeSize * safeDpr);
    this.canvas.height = Math.round(safeSize * safeDpr);
    this.canvas.style.width = `${safeSize}px`;
    this.canvas.style.height = `${safeSize}px`;

    this.palette = this.buildPalette((safeSize / 2) * 0.96);
  }

  private buildPalette(r: number): CachedPalette {
    const ctx = this.ctx;
    const outerR = r * WHEEL_GEOMETRY.pocketOuterRadius;
    const midR = r * WHEEL_GEOMETRY.numberRingInnerRadius;
    const innerR = r * WHEEL_GEOMETRY.pocketInnerRadius;
    const turretR = r * WHEEL_GEOMETRY.turretOuterRadius;
    const capR = turretR * 0.45;

    const shellGrad = ctx.createRadialGradient(-r * 0.24, -r * 0.28, r * 0.52, 0, 0, r);
    shellGrad.addColorStop(0, '#ff4726');
    shellGrad.addColorStop(0.55, '#c9230e');
    shellGrad.addColorStop(0.84, '#7d1007');
    shellGrad.addColorStop(0.95, '#d63218');
    shellGrad.addColorStop(1, '#3b0703');

    const trackGrooveGrad = ctx.createRadialGradient(0, 0, r * 0.805, 0, 0, r * 0.905);
    trackGrooveGrad.addColorStop(0, '#1f0d09');
    trackGrooveGrad.addColorStop(0.32, '#0e0706');
    trackGrooveGrad.addColorStop(0.62, '#2c130e');
    trackGrooveGrad.addColorStop(0.86, '#100605');
    trackGrooveGrad.addColorStop(1, '#68190d');

    const apronGrad = ctx.createRadialGradient(-r * 0.14, -r * 0.18, r * 0.65, 0, 0, r * 0.835);
    apronGrad.addColorStop(0, '#361410');
    apronGrad.addColorStop(0.55, '#1d0b09');
    apronGrad.addColorStop(0.92, '#110606');
    apronGrad.addColorStop(1, '#080303');

    const coneGrad = ctx.createRadialGradient(-r * 0.07, -r * 0.07, r * 0.14, 0, 0, innerR);
    coneGrad.addColorStop(0, '#4f2018');
    coneGrad.addColorStop(0.45, '#29100d');
    coneGrad.addColorStop(0.84, '#140808');
    coneGrad.addColorStop(1, '#080304');

    const hubGrad = ctx.createRadialGradient(-turretR * 0.28, -turretR * 0.28, turretR * 0.08, 0, 0, turretR);
    hubGrad.addColorStop(0, '#ffffff');
    hubGrad.addColorStop(0.25, '#f2d586');
    hubGrad.addColorStop(0.58, '#9b7126');
    hubGrad.addColorStop(0.84, '#e6c169');
    hubGrad.addColorStop(1, '#4c320b');

    const capGrad = ctx.createRadialGradient(-capR * 0.32, -capR * 0.32, capR * 0.08, 0, 0, capR);
    capGrad.addColorStop(0, '#ffffff');
    capGrad.addColorStop(0.35, '#ffe7a6');
    capGrad.addColorStop(0.78, '#996f24');
    capGrad.addColorStop(1, '#4d320b');

    const sheenGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.05, 0, 0, r);
    sheenGrad.addColorStop(0, 'rgba(255, 248, 232, 0.14)');
    sheenGrad.addColorStop(0.45, 'rgba(255, 235, 200, 0.03)');
    sheenGrad.addColorStop(0.85, 'rgba(0, 0, 0, 0)');
    sheenGrad.addColorStop(1, 'rgba(0, 0, 0, 0.22)');

    const makeRingGrad = (r0: number, r1: number, c0: string, c1: string, c2: string) => {
      const g = ctx.createRadialGradient(0, 0, r0, 0, 0, r1);
      g.addColorStop(0, c0);
      g.addColorStop(0.58, c1);
      g.addColorStop(1, c2);
      return g;
    };

    const deflectorGrad = ctx.createLinearGradient(-r * 0.036, -r * 0.013, r * 0.036, r * 0.013);
    deflectorGrad.addColorStop(0, '#ffffff');
    deflectorGrad.addColorStop(0.32, '#f5d27a');
    deflectorGrad.addColorStop(0.65, '#8c621d');
    deflectorGrad.addColorStop(1, '#fff0be');

    const armGrad = ctx.createLinearGradient(0, -r * 0.015, 0, r * 0.015);
    armGrad.addColorStop(0, '#ffffff');
    armGrad.addColorStop(0.35, '#eed082');
    armGrad.addColorStop(0.72, '#856020');
    armGrad.addColorStop(1, '#e5c16a');

    const embGrad = ctx.createLinearGradient(-r * 0.036, -r * 0.056, r * 0.036, r * 0.056);
    embGrad.addColorStop(0, '#3a3f4a');
    embGrad.addColorStop(0.45, '#0b0c10');
    embGrad.addColorStop(1, '#262932');

    return {
      shellGrad,
      trackGrooveGrad,
      apronGrad,
      coneGrad,
      hubGrad,
      capGrad,
      sheenGrad,
      outerSector: {
        green: makeRingGrad(midR, outerR, '#0a6330', '#16a34a', '#0a6330'),
        red: makeRingGrad(midR, outerR, '#8f1215', '#dc2626', '#8f1215'),
        black: makeRingGrad(midR, outerR, '#0b0d12', '#1f232c', '#0b0d12'),
      },
      wellSector: {
        green: makeRingGrad(innerR, midR, '#084f24', '#12823c', '#060709'),
        red: makeRingGrad(innerR, midR, '#690b0f', '#ab181c', '#060709'),
        black: makeRingGrad(innerR, midR, '#08090c', '#181b22', '#060709'),
      },
      deflectorGrad,
      armGrad,
      embGrad,
    };
  }

  emitImpact(ballAngle: number, ballRadius: number, intensity: 'deflector' | 'settle'): void {
    const half = this.cssSize / 2;
    const r = half * 0.96;
    const x = Math.cos(ballAngle) * r * ballRadius;
    const y = Math.sin(ballAngle) * r * ballRadius;

    this.ripples.push({
      x,
      y,
      radius: r * 0.02,
      maxRadius: r * (intensity === 'settle' ? 0.16 : 0.095),
      alpha: intensity === 'settle' ? 0.95 : 0.72,
    });

    const count = intensity === 'settle' ? 22 : 9;
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = (intensity === 'settle' ? 42 : 26) + Math.random() * (intensity === 'settle' ? 95 : 55);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.45,
        size: (intensity === 'settle' ? 2.4 : 1.7) + Math.random() * 1.8,
        hue: i % 3 === 0 ? '#fff6cf' : i % 3 === 1 ? '#ffbe42' : '#ff5e2b',
      });
    }
  }

  private updateEffects(timeSec: number): void {
    const dt = this.lastTickTime === 0 ? 0.016 : Math.min(0.05, Math.max(0.001, timeSec - this.lastTickTime));
    this.lastTickTime = timeSec;

    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const p = this.sparks[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.sparks.splice(i, 1);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      const rip = this.ripples[i]!;
      rip.radius += (rip.maxRadius - rip.radius) * Math.min(1, dt * 8.5);
      rip.alpha -= dt * 1.9;
      if (rip.alpha <= 0.02) {
        this.ripples.splice(i, 1);
      }
    }
  }

  private drawBowl(ctx: CanvasRenderingContext2D, r: number, pal: CachedPalette): void {
    // Glossy crimson outer shell
    ctx.beginPath();
    ctx.arc(0, 0, r * WHEEL_GEOMETRY.outerRimRadius, 0, Math.PI * 2);
    ctx.fillStyle = pal.shellGrad;
    ctx.fill();

    // Champagne-gold outer rim trim
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.982, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.72)';
    ctx.lineWidth = r * 0.009;
    ctx.stroke();

    // Glossy top specular arc on crimson lacquer
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.942, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.strokeStyle = 'rgba(255, 235, 210, 0.34)';
    ctx.lineWidth = r * 0.022;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Recessed ball track groove
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.902, 0, Math.PI * 2);
    ctx.fillStyle = pal.trackGrooveGrad;
    ctx.fill();

    // Sloped deflector apron
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.835, 0, Math.PI * 2);
    ctx.fillStyle = pal.apronGrad;
    ctx.fill();

    // Inner gold-chrome LED pinstripe
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.833, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 214, 112, 0.72)';
    ctx.lineWidth = r * 0.0055;
    ctx.stroke();

    // 8 diamond brass deflectors
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI * 2) / 8 + Math.PI / 8;
      const dx = Math.cos(angle) * r * WHEEL_GEOMETRY.deflectorRadius;
      const dy = Math.sin(angle) * r * WHEEL_GEOMETRY.deflectorRadius;
      const tangential = i % 2 === 0;
      const halfLen = r * (tangential ? 0.036 : 0.025);
      const halfWid = r * (tangential ? 0.011 : 0.013);

      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(angle + (tangential ? Math.PI / 2 : 0));

      ctx.beginPath();
      ctx.moveTo(-halfLen, 0);
      ctx.lineTo(0, -halfWid);
      ctx.lineTo(halfLen, 0);
      ctx.lineTo(0, halfWid);
      ctx.closePath();
      ctx.fillStyle = pal.deflectorGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-halfLen * 0.85, 0);
      ctx.lineTo(halfLen * 0.85, 0);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(0.8, r * 0.0028);
      ctx.stroke();
      ctx.restore();
    }

    // Black faceted studio diamond emblem at 6 o'clock
    ctx.save();
    ctx.translate(0, r * 0.942);
    const embW = r * 0.036;
    const embH = r * 0.056;
    ctx.beginPath();
    ctx.moveTo(0, -embH * 0.85);
    ctx.lineTo(embW, embH * 0.45);
    ctx.lineTo(0, embH * 0.72);
    ctx.lineTo(-embW, embH * 0.45);
    ctx.closePath();
    ctx.fillStyle = pal.embGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 236, 245, 0.8)';
    ctx.lineWidth = Math.max(1, r * 0.004);
    ctx.stroke();
    ctx.restore();

    // Recessed dark ring framing rotor
    ctx.beginPath();
    ctx.arc(0, 0, r * (WHEEL_GEOMETRY.pocketOuterRadius + 0.012), 0, Math.PI * 2);
    ctx.fillStyle = '#070404';
    ctx.fill();
  }

  private drawRotor(ctx: CanvasRenderingContext2D, r: number, pal: CachedPalette): void {
    const outerR = r * WHEEL_GEOMETRY.pocketOuterRadius;
    const midR = r * WHEEL_GEOMETRY.numberRingInnerRadius;
    const innerR = r * WHEEL_GEOMETRY.pocketInnerRadius;
    const textR = (outerR + midR) * 0.503;
    const fontSingle = `700 ${Math.max(8, Math.round(r * 0.054))}px "Inter", sans-serif`;
    const fontDouble = `700 ${Math.max(7.5, Math.round(r * 0.049))}px "Inter", sans-serif`;

    // 1. All 38 colored pocket sectors & inner pocket wells
    for (let i = 0; i < POCKET_COUNT; i += 1) {
      const p = PRECOMPUTED_POCKETS[i]!;

      ctx.beginPath();
      ctx.arc(0, 0, outerR, p.startAngle, p.endAngle);
      ctx.arc(0, 0, midR, p.endAngle, p.startAngle, true);
      ctx.closePath();
      ctx.fillStyle = pal.outerSector[p.color];
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, midR, p.startAngle, p.endAngle);
      ctx.arc(0, 0, innerR, p.endAngle, p.startAngle, true);
      ctx.closePath();
      ctx.fillStyle = pal.wellSector[p.color];
      ctx.fill();
    }

    // 2. Pocket numbers (crisp white outward-facing)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < POCKET_COUNT; i += 1) {
      const p = PRECOMPUTED_POCKETS[i]!;
      ctx.save();
      ctx.rotate(p.centerAngle + Math.PI / 2);
      ctx.font = p.label.length >= 2 ? fontDouble : fontSingle;
      ctx.fillText(p.label, 0, -textR);
      ctx.restore();
    }

    // 3. Batched gold metallic fret dividers (single path stroke = super fast!)
    ctx.beginPath();
    for (let i = 0; i < POCKET_COUNT; i += 1) {
      const p = PRECOMPUTED_POCKETS[i]!;
      ctx.moveTo(p.divCos * innerR, p.divSin * innerR);
      ctx.lineTo(p.divCos * outerR, p.divSin * outerR);
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.lineWidth = Math.max(1.8, r * 0.008);
    ctx.stroke();
    ctx.strokeStyle = '#f1ce7a';
    ctx.lineWidth = Math.max(1.0, r * 0.0044);
    ctx.stroke();

    // Circular gold separation rings
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.strokeStyle = '#e8c166';
    ctx.lineWidth = Math.max(1.2, r * 0.011);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, midR, 0, Math.PI * 2);
    ctx.strokeStyle = '#f5d78c';
    ctx.lineWidth = Math.max(1, r * 0.006);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, Math.PI * 2);
    ctx.strokeStyle = '#d4a644';
    ctx.lineWidth = Math.max(1.2, r * 0.009);
    ctx.stroke();

    // 4. Inner dark crimson-obsidian cone & filigree rings
    ctx.beginPath();
    ctx.arc(0, 0, innerR - r * 0.004, 0, Math.PI * 2);
    ctx.fillStyle = pal.coneGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(246, 210, 122, 0.42)';
    ctx.lineWidth = Math.max(0.8, r * 0.0034);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
    ctx.stroke();

    // 5. Chrome & gold 4-arm turret
    const turretR = r * WHEEL_GEOMETRY.turretOuterRadius;
    const armLen = r * 0.345;
    const knobR = r * 0.03;

    for (let arm = 0; arm < 4; arm += 1) {
      ctx.save();
      ctx.rotate((arm * Math.PI) / 2);

      ctx.beginPath();
      ctx.moveTo(turretR * 0.55, 0);
      ctx.lineTo(armLen, 0);
      ctx.strokeStyle = pal.armGrad;
      ctx.lineWidth = r * 0.023;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(armLen, 0, knobR, 0, Math.PI * 2);
      ctx.fillStyle = '#e8c166';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(armLen - knobR * 0.25, -knobR * 0.25, knobR * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.fill();
      ctx.restore();
    }

    // Stepped central brass hub
    ctx.beginPath();
    ctx.arc(0, 0, turretR, 0, Math.PI * 2);
    ctx.fillStyle = pal.hubGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, turretR * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = pal.capGrad;
    ctx.fill();
  }

  render(frame: WheelFrameState, options: WheelRenderOptions): void {
    if (!this.palette || this.cssSize === 0) return;

    this.updateEffects(options.timeSec);

    const ctx = this.ctx;
    const pal = this.palette;
    const size = this.cssSize;
    const half = size / 2;
    const r = half * 0.96;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.translate(half, half);

    // 1. Crimson glossy bowl & deflectors
    this.drawBowl(ctx, r, pal);

    // 2. Pulsing LED halo ring along inner track lip
    const pulse = 0.5 + 0.5 * Math.sin(options.timeSec * (options.isSpinning ? 8.5 : 2.2));
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.897, 0, Math.PI * 2);
    ctx.strokeStyle = options.isSpinning
      ? `rgba(255, 165, 62, ${0.35 + pulse * 0.5})`
      : `rgba(255, 224, 138, ${0.22 + pulse * 0.28})`;
    ctx.lineWidth = r * 0.011;
    ctx.shadowColor = options.isSpinning ? 'rgba(255, 110, 28, 0.85)' : 'rgba(255, 212, 92, 0.6)';
    ctx.shadowBlur = r * 0.04;
    ctx.stroke();
    ctx.restore();

    // 3. Rotating 38-pocket rotor
    ctx.save();
    ctx.rotate(frame.wheelAngle);
    this.drawRotor(ctx, r, pal);

    // 4. Winning pocket fiery gold spotlight beam (rotor space)
    if (options.winningPocketIndex !== null && options.highlightAlpha > 0.01) {
      const p = PRECOMPUTED_POCKETS[options.winningPocketIndex];
      if (p) {
        const outerR = r * WHEEL_GEOMETRY.pocketOuterRadius;
        const innerR = r * WHEEL_GEOMETRY.pocketInnerRadius;
        const glowPulse = 0.72 + 0.28 * Math.sin(options.timeSec * 7);

        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, outerR, p.startAngle, p.endAngle);
        ctx.arc(0, 0, innerR, p.endAngle, p.startAngle, true);
        ctx.closePath();

        ctx.fillStyle = `rgba(255, 226, 128, ${0.42 * options.highlightAlpha * glowPulse})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 240, 175, ${0.98 * options.highlightAlpha})`;
        ctx.lineWidth = Math.max(2, r * 0.011);
        ctx.shadowColor = 'rgba(255, 192, 48, 1)';
        ctx.shadowBlur = r * 0.065;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore(); // exit rotor rotation

    // 5. Fixed overhead studio specular reflection
    ctx.beginPath();
    ctx.arc(0, 0, r * WHEEL_GEOMETRY.outerRimRadius, 0, Math.PI * 2);
    ctx.fillStyle = pal.sheenGrad;
    ctx.fill();

    // 6. Impact ripples
    for (const rip of this.ripples) {
      ctx.beginPath();
      ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 214, 102, ${Math.max(0, rip.alpha)})`;
      ctx.lineWidth = Math.max(1.2, r * 0.008);
      ctx.stroke();
    }

    // 7. Ball comet trail
    if (options.showBall && !frame.settled && options.ballTrail.length > 1 && frame.ballSpeedNormalized > 0.08) {
      const ballR = Math.max(3.5, r * WHEEL_GEOMETRY.ballRadiusRatio);
      const len = options.ballTrail.length;
      for (let i = 0; i < len; i += 1) {
        const pt = options.ballTrail[i]!;
        const ratio = (i + 1) / len;
        const tx = Math.cos(pt.angle) * r * pt.radius;
        const ty = Math.sin(pt.angle) * r * pt.radius;
        const alpha = ratio * ratio * 0.36 * frame.ballSpeedNormalized;
        ctx.beginPath();
        ctx.arc(tx, ty, ballR * (0.45 + ratio * 0.55), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 224, 148, ${alpha})`;
        ctx.fill();
      }
    }

    // 8. Ivory roulette ball with elevation shadow
    if (options.showBall) {
      const bx = Math.cos(frame.ballAngle) * r * frame.ballRadius;
      const by = Math.sin(frame.ballAngle) * r * frame.ballRadius;
      const ballR = Math.max(3.6, r * WHEEL_GEOMETRY.ballRadiusRatio);

      const shadowOffset = ballR * (0.28 + frame.ballHeight * 0.58);
      ctx.beginPath();
      ctx.ellipse(
        bx + shadowOffset,
        by + shadowOffset * 1.15,
        ballR * (1 + frame.ballHeight * 0.18),
        ballR * (0.85 + frame.ballHeight * 0.14),
        Math.PI / 4,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = `rgba(0, 0, 0, ${0.58 - frame.ballHeight * 0.15})`;
      ctx.fill();

      const ballGrad = ctx.createRadialGradient(
        bx - ballR * 0.34,
        by - ballR * 0.36,
        ballR * 0.08,
        bx,
        by,
        ballR,
      );
      ballGrad.addColorStop(0, '#ffffff');
      ballGrad.addColorStop(0.32, '#fffdf6');
      ballGrad.addColorStop(0.74, '#ded7c8');
      ballGrad.addColorStop(1, '#8c8374');

      ctx.beginPath();
      ctx.arc(bx, by, ballR, 0, Math.PI * 2);
      ctx.fillStyle = ballGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bx - ballR * 0.3, by - ballR * 0.32, ballR * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.fill();
    }

    // 9. Fiery ember sparks
    for (const p of this.sparks) {
      const t = 1 - p.life / p.maxLife;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * t, 0, Math.PI * 2);
      ctx.fillStyle = p.hue;
      ctx.globalAlpha = Math.max(0, t);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }
}
