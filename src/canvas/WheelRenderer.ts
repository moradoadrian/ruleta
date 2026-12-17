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

/**
 * High-DPI Canvas 2D Live Studio Double-Zero (0 & 00) Roulette Renderer.
 * Inspired by glossy crimson-lacquer & illuminated LED live casino broadcast wheels,
 * featuring offscreen static caches, comet ball trail, impact sparks & studio lighting.
 */
export class WheelRenderer {
  private ctx: CanvasRenderingContext2D;
  private cssSize = 0;
  private dpr = 1;

  private bowlCache: HTMLCanvasElement | null = null;
  private rotorCache: HTMLCanvasElement | null = null;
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
    const safeSize = Math.max(220, Math.round(cssSize));
    const safeDpr = Math.min(Math.max(1, dpr), 2.5);
    if (safeSize === this.cssSize && safeDpr === this.dpr && this.bowlCache && this.rotorCache) {
      return;
    }

    this.cssSize = safeSize;
    this.dpr = safeDpr;

    this.canvas.width = Math.round(safeSize * safeDpr);
    this.canvas.height = Math.round(safeSize * safeDpr);
    this.canvas.style.width = `${safeSize}px`;
    this.canvas.style.height = `${safeSize}px`;

    this.buildBowlCache();
    this.buildRotorCache();
  }

  /**
   * Triggers luminous golden ember sparks & expanding shockwave ripple at normalized coordinates.
   */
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

    const count = intensity === 'settle' ? 24 : 10;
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

  private createOffscreen(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; r: number } {
    const off = document.createElement('canvas');
    off.width = Math.round(this.cssSize * this.dpr);
    off.height = Math.round(this.cssSize * this.dpr);
    const ctx = off.getContext('2d')!;
    ctx.scale(this.dpr, this.dpr);
    const half = this.cssSize / 2;
    ctx.translate(half, half);
    return { canvas: off, ctx, r: half * 0.96 };
  }

  private buildBowlCache(): void {
    const { canvas, ctx, r } = this.createOffscreen();

    // Outer ambient studio shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.84)';
    ctx.shadowBlur = r * 0.09;
    ctx.shadowOffsetY = r * 0.035;
    ctx.beginPath();
    ctx.arc(0, 0, r * WHEEL_GEOMETRY.outerRimRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#240603';
    ctx.fill();
    ctx.restore();

    // Signature glossy crimson-red lacquered TV studio outer shell
    const shellGrad = ctx.createRadialGradient(-r * 0.24, -r * 0.28, r * 0.52, 0, 0, r);
    shellGrad.addColorStop(0, '#ff4726');
    shellGrad.addColorStop(0.55, '#c9230e');
    shellGrad.addColorStop(0.84, '#7d1007');
    shellGrad.addColorStop(0.95, '#d63218');
    shellGrad.addColorStop(1, '#3b0703');

    ctx.beginPath();
    ctx.arc(0, 0, r * WHEEL_GEOMETRY.outerRimRadius, 0, Math.PI * 2);
    ctx.fillStyle = shellGrad;
    ctx.fill();

    // Brushed chrome & champagne-gold outer ring trim
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.982, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.72)';
    ctx.lineWidth = r * 0.009;
    ctx.stroke();

    // Glossy specular top highlight arc on crimson lacquer
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.942, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.strokeStyle = 'rgba(255, 235, 210, 0.34)';
    ctx.lineWidth = r * 0.022;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // Deep recessed obsidian-mahogany ball track groove
    const trackGrooveGrad = ctx.createRadialGradient(0, 0, r * 0.805, 0, 0, r * 0.905);
    trackGrooveGrad.addColorStop(0, '#1f0d09');
    trackGrooveGrad.addColorStop(0.32, '#0e0706');
    trackGrooveGrad.addColorStop(0.62, '#2c130e');
    trackGrooveGrad.addColorStop(0.86, '#100605');
    trackGrooveGrad.addColorStop(1, '#68190d');

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.902, 0, Math.PI * 2);
    ctx.fillStyle = trackGrooveGrad;
    ctx.fill();

    // Warm LED-lit metallic inner track rim
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.899, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 215, 118, 0.58)';
    ctx.lineWidth = r * 0.007;
    ctx.stroke();

    // Sloped smoked-ebony / crimson deflector apron
    const apronGrad = ctx.createRadialGradient(-r * 0.14, -r * 0.18, r * 0.65, 0, 0, r * 0.835);
    apronGrad.addColorStop(0, '#361410');
    apronGrad.addColorStop(0.55, '#1d0b09');
    apronGrad.addColorStop(0.92, '#110606');
    apronGrad.addColorStop(1, '#080303');

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.835, 0, Math.PI * 2);
    ctx.fillStyle = apronGrad;
    ctx.fill();

    // Inner gold-chrome LED pinstripe
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.833, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 214, 112, 0.72)';
    ctx.lineWidth = r * 0.0055;
    ctx.stroke();

    // 8 chrome-gold diamond deflectors (alternating radial & tangential)
    const deflectorCount = 8;
    for (let i = 0; i < deflectorCount; i += 1) {
      const angle = (i * Math.PI * 2) / deflectorCount + Math.PI / 8;
      const dx = Math.cos(angle) * r * WHEEL_GEOMETRY.deflectorRadius;
      const dy = Math.sin(angle) * r * WHEEL_GEOMETRY.deflectorRadius;
      const tangential = i % 2 === 0;

      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(angle + (tangential ? Math.PI / 2 : 0));

      const halfLen = r * (tangential ? 0.036 : 0.025);
      const halfWid = r * (tangential ? 0.011 : 0.013);

      // Shadow
      ctx.save();
      ctx.translate(r * 0.005, r * 0.007);
      ctx.beginPath();
      ctx.moveTo(-halfLen, 0);
      ctx.lineTo(0, -halfWid);
      ctx.lineTo(halfLen, 0);
      ctx.lineTo(0, halfWid);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fill();
      ctx.restore();

      // Chrome-gold diamond
      const brassGrad = ctx.createLinearGradient(-halfLen, -halfWid, halfLen, halfWid);
      brassGrad.addColorStop(0, '#ffffff');
      brassGrad.addColorStop(0.32, '#f5d27a');
      brassGrad.addColorStop(0.65, '#8c621d');
      brassGrad.addColorStop(1, '#fff0be');

      ctx.beginPath();
      ctx.moveTo(-halfLen, 0);
      ctx.lineTo(0, -halfWid);
      ctx.lineTo(halfLen, 0);
      ctx.lineTo(0, halfWid);
      ctx.closePath();
      ctx.fillStyle = brassGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-halfLen * 0.85, 0);
      ctx.lineTo(halfLen * 0.85, 0);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(0.8, r * 0.0028);
      ctx.stroke();
      ctx.restore();
    }

    // Iconic black faceted studio diamond emblem at 6 o'clock on the outer crimson rim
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
    const embGrad = ctx.createLinearGradient(-embW, -embH, embW, embH);
    embGrad.addColorStop(0, '#3a3f4a');
    embGrad.addColorStop(0.45, '#0b0c10');
    embGrad.addColorStop(1, '#262932');
    ctx.fillStyle = embGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 236, 245, 0.8)';
    ctx.lineWidth = Math.max(1, r * 0.004);
    ctx.stroke();
    ctx.restore();

    // Recessed shadow framing rotor
    ctx.beginPath();
    ctx.arc(0, 0, r * (WHEEL_GEOMETRY.pocketOuterRadius + 0.012), 0, Math.PI * 2);
    ctx.fillStyle = '#070404';
    ctx.fill();

    this.bowlCache = canvas;
  }

  private buildRotorCache(): void {
    const { canvas, ctx, r } = this.createOffscreen();

    const outerR = r * WHEEL_GEOMETRY.pocketOuterRadius;
    const midR = r * WHEEL_GEOMETRY.numberRingInnerRadius;
    const innerR = r * WHEEL_GEOMETRY.pocketInnerRadius;

    // 1. All 38 American Double-Zero pockets (0, 00, 1..36)
    for (let i = 0; i < POCKET_COUNT; i += 1) {
      const num = AMERICAN_WHEEL_SEQUENCE[i]!;
      const color = getPocketColor(num);
      const centerAngle = getPocketLocalAngle(i);
      const startAngle = centerAngle - POCKET_ARC / 2;
      const endAngle = centerAngle + POCKET_ARC / 2;

      // Outer number ring sector
      ctx.beginPath();
      ctx.arc(0, 0, outerR, startAngle, endAngle);
      ctx.arc(0, 0, midR, endAngle, startAngle, true);
      ctx.closePath();

      const outerPalette =
        color === 'green'
          ? ['#16a34a', '#0a6330']
          : color === 'red'
            ? ['#dc2626', '#8f1215']
            : ['#1f232c', '#0b0d12'];

      const sectorGrad = ctx.createRadialGradient(0, 0, midR, 0, 0, outerR);
      sectorGrad.addColorStop(0, outerPalette[1]!);
      sectorGrad.addColorStop(0.55, outerPalette[0]!);
      sectorGrad.addColorStop(1, outerPalette[1]!);
      ctx.fillStyle = sectorGrad;
      ctx.fill();

      // Recessed inner pocket well
      ctx.beginPath();
      ctx.arc(0, 0, midR, startAngle, endAngle);
      ctx.arc(0, 0, innerR, endAngle, startAngle, true);
      ctx.closePath();

      const wellPalette =
        color === 'green'
          ? ['#084f24', '#12823c']
          : color === 'red'
            ? ['#690b0f', '#ab181c']
            : ['#08090c', '#181b22'];

      const wellGrad = ctx.createRadialGradient(0, 0, innerR, 0, 0, midR);
      wellGrad.addColorStop(0, wellPalette[0]!);
      wellGrad.addColorStop(0.65, wellPalette[1]!);
      wellGrad.addColorStop(1, '#060709');
      ctx.fillStyle = wellGrad;
      ctx.fill();

      // Outward-facing crisp label (supports '00' cleanly)
      ctx.save();
      ctx.rotate(centerAngle + Math.PI / 2);
      const label = String(num);
      const textR = (outerR + midR) * 0.503;
      const fontSize = Math.max(8, Math.round(r * (label.length >= 2 ? 0.05 : 0.054)));
      ctx.font = `700 ${fontSize}px "Inter", "Playfair Display", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fillText(label, 0.6, -textR + 0.8);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, 0, -textR);
      ctx.restore();
    }

    // 2. Gold metallic fret dividers
    for (let i = 0; i < POCKET_COUNT; i += 1) {
      const dividerAngle = getPocketLocalAngle(i) - POCKET_ARC / 2;
      const cos = Math.cos(dividerAngle);
      const sin = Math.sin(dividerAngle);

      ctx.beginPath();
      ctx.moveTo(cos * innerR, sin * innerR);
      ctx.lineTo(cos * outerR, sin * outerR);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.lineWidth = Math.max(1.8, r * 0.008);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cos * innerR, sin * innerR);
      ctx.lineTo(cos * outerR, sin * outerR);
      ctx.strokeStyle = '#f1ce7a';
      ctx.lineWidth = Math.max(1.0, r * 0.0044);
      ctx.stroke();
    }

    // Gold/chrome concentric rings
    const ringDefs: readonly { radius: number; width: number; color: string }[] = [
      { radius: outerR, width: r * 0.011, color: '#e8c166' },
      { radius: midR, width: r * 0.006, color: '#f5d78c' },
      { radius: innerR, width: r * 0.009, color: '#d4a644' },
    ];
    for (const ring of ringDefs) {
      ctx.beginPath();
      ctx.arc(0, 0, ring.radius, 0, Math.PI * 2);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1.2, ring.width);
      ctx.stroke();
    }

    // 3. Inner brushed metallic & dark crimson-obsidian cone
    const coneGrad = ctx.createRadialGradient(-r * 0.07, -r * 0.07, r * 0.14, 0, 0, innerR);
    coneGrad.addColorStop(0, '#4f2018');
    coneGrad.addColorStop(0.45, '#29100d');
    coneGrad.addColorStop(0.84, '#140808');
    coneGrad.addColorStop(1, '#080304');

    ctx.beginPath();
    ctx.arc(0, 0, innerR - r * 0.004, 0, Math.PI * 2);
    ctx.fillStyle = coneGrad;
    ctx.fill();

    // Illuminated gold filigree rings on inner cone
    for (const ratio of [0.44, 0.35]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * ratio, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(246, 210, 122, 0.42)';
      ctx.lineWidth = Math.max(0.8, r * 0.0034);
      ctx.stroke();
    }

    // 4. Mirror-chrome & gold 4-arm studio turret
    const turretR = r * WHEEL_GEOMETRY.turretOuterRadius;
    const armLen = r * 0.345;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = r * 0.06;
    ctx.beginPath();
    ctx.arc(0, 0, turretR, 0, Math.PI * 2);
    ctx.fillStyle = '#3d280b';
    ctx.fill();
    ctx.restore();

    for (let arm = 0; arm < 4; arm += 1) {
      const a = (arm * Math.PI) / 2;
      ctx.save();
      ctx.rotate(a);

      ctx.beginPath();
      ctx.moveTo(turretR * 0.5, r * 0.006);
      ctx.lineTo(armLen, r * 0.006);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = r * 0.032;
      ctx.lineCap = 'round';
      ctx.stroke();

      const armGrad = ctx.createLinearGradient(0, -r * 0.015, 0, r * 0.015);
      armGrad.addColorStop(0, '#ffffff');
      armGrad.addColorStop(0.35, '#eed082');
      armGrad.addColorStop(0.72, '#856020');
      armGrad.addColorStop(1, '#e5c16a');

      ctx.beginPath();
      ctx.moveTo(turretR * 0.55, 0);
      ctx.lineTo(armLen, 0);
      ctx.strokeStyle = armGrad;
      ctx.lineWidth = r * 0.023;
      ctx.lineCap = 'round';
      ctx.stroke();

      const knobR = r * 0.03;
      const knobGrad = ctx.createRadialGradient(
        armLen - knobR * 0.34,
        -knobR * 0.34,
        knobR * 0.1,
        armLen,
        0,
        knobR,
      );
      knobGrad.addColorStop(0, '#ffffff');
      knobGrad.addColorStop(0.42, '#f0cc74');
      knobGrad.addColorStop(0.85, '#7e591c');
      knobGrad.addColorStop(1, '#3d2808');

      ctx.beginPath();
      ctx.arc(armLen, 0, knobR, 0, Math.PI * 2);
      ctx.fillStyle = knobGrad;
      ctx.fill();
      ctx.restore();
    }

    const hubGrad = ctx.createRadialGradient(-turretR * 0.28, -turretR * 0.28, turretR * 0.08, 0, 0, turretR);
    hubGrad.addColorStop(0, '#ffffff');
    hubGrad.addColorStop(0.25, '#f2d586');
    hubGrad.addColorStop(0.58, '#9b7126');
    hubGrad.addColorStop(0.84, '#e6c169');
    hubGrad.addColorStop(1, '#4c320b');

    ctx.beginPath();
    ctx.arc(0, 0, turretR, 0, Math.PI * 2);
    ctx.fillStyle = hubGrad;
    ctx.fill();

    const capR = turretR * 0.45;
    const capGrad = ctx.createRadialGradient(-capR * 0.32, -capR * 0.32, capR * 0.08, 0, 0, capR);
    capGrad.addColorStop(0, '#ffffff');
    capGrad.addColorStop(0.35, '#ffe7a6');
    capGrad.addColorStop(0.78, '#996f24');
    capGrad.addColorStop(1, '#4d320b');

    ctx.beginPath();
    ctx.arc(0, 0, capR, 0, Math.PI * 2);
    ctx.fillStyle = capGrad;
    ctx.fill();

    this.rotorCache = canvas;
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

  render(frame: WheelFrameState, options: WheelRenderOptions): void {
    if (!this.bowlCache || !this.rotorCache || this.cssSize === 0) return;

    this.updateEffects(options.timeSec);

    const ctx = this.ctx;
    const size = this.cssSize;
    const half = size / 2;
    const r = half * 0.96;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // 1. Static glossy crimson bowl & deflectors
    ctx.drawImage(this.bowlCache, 0, 0, size, size);

    // 2. Dynamic pulsing LED halo along the inner bowl lip
    ctx.save();
    ctx.translate(half, half);
    const pulse = 0.5 + 0.5 * Math.sin(options.timeSec * (options.isSpinning ? 8.5 : 2.2));
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.897, 0, Math.PI * 2);
    ctx.strokeStyle = options.isSpinning
      ? `rgba(255, 165, 62, ${0.35 + pulse * 0.5})`
      : `rgba(255, 224, 138, ${0.22 + pulse * 0.28})`;
    ctx.lineWidth = r * 0.011;
    ctx.shadowColor = options.isSpinning ? 'rgba(255, 110, 28, 0.85)' : 'rgba(255, 212, 92, 0.6)';
    ctx.shadowBlur = r * 0.045;
    ctx.stroke();
    ctx.restore();

    // 3. Rotating 38-pocket rotor
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(frame.wheelAngle);
    ctx.drawImage(this.rotorCache, -half, -half, size, size);

    // 4. Winning pocket fiery gold spotlight beam (rotor coordinates)
    if (options.winningPocketIndex !== null && options.highlightAlpha > 0.01) {
      const centerAngle = getPocketLocalAngle(options.winningPocketIndex);
      const startAngle = centerAngle - POCKET_ARC / 2;
      const endAngle = centerAngle + POCKET_ARC / 2;
      const outerR = r * WHEEL_GEOMETRY.pocketOuterRadius;
      const innerR = r * WHEEL_GEOMETRY.pocketInnerRadius;
      const glowPulse = 0.72 + 0.28 * Math.sin(options.timeSec * 7);

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, outerR, startAngle, endAngle);
      ctx.arc(0, 0, innerR, endAngle, startAngle, true);
      ctx.closePath();

      ctx.fillStyle = `rgba(255, 226, 128, ${0.42 * options.highlightAlpha * glowPulse})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 240, 175, ${0.98 * options.highlightAlpha})`;
      ctx.lineWidth = Math.max(2, r * 0.011);
      ctx.shadowColor = 'rgba(255, 192, 48, 1)';
      ctx.shadowBlur = r * 0.075;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // exit rotor rotation

    // 5. World-space dynamic lighting, comet ball trail, impact sparks & ivory ball
    ctx.save();
    ctx.translate(half, half);

    // Fixed overhead TV studio specular sheen
    const sheenGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.05, 0, 0, r);
    sheenGrad.addColorStop(0, 'rgba(255, 248, 232, 0.14)');
    sheenGrad.addColorStop(0.45, 'rgba(255, 235, 200, 0.03)');
    sheenGrad.addColorStop(0.85, 'rgba(0, 0, 0, 0)');
    sheenGrad.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.beginPath();
    ctx.arc(0, 0, r * WHEEL_GEOMETRY.outerRimRadius, 0, Math.PI * 2);
    ctx.fillStyle = sheenGrad;
    ctx.fill();

    // Expanding golden impact ripples
    for (const rip of this.ripples) {
      ctx.beginPath();
      ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 214, 102, ${Math.max(0, rip.alpha)})`;
      ctx.lineWidth = Math.max(1.2, r * 0.008);
      ctx.stroke();
    }

    // Glowing ball motion comet trail while spinning rapidly
    if (options.showBall && !frame.settled && options.ballTrail.length > 1 && frame.ballSpeedNormalized > 0.08) {
      const ballR = Math.max(3.5, r * WHEEL_GEOMETRY.ballRadiusRatio);
      const len = options.ballTrail.length;
      for (let i = 0; i < len; i += 1) {
        const pt = options.ballTrail[i]!;
        const ratio = (i + 1) / len; // 0 = oldest, 1 = newest
        const tx = Math.cos(pt.angle) * r * pt.radius;
        const ty = Math.sin(pt.angle) * r * pt.radius;
        const alpha = ratio * ratio * 0.36 * frame.ballSpeedNormalized;
        ctx.beginPath();
        ctx.arc(tx, ty, ballR * (0.45 + ratio * 0.55), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 224, 148, ${alpha})`;
        ctx.fill();
      }
    }

    // Ivory ball with 3D elevation shadow & studio gleam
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

    // Fiery golden ember sparks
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
    ctx.restore();
  }
}
