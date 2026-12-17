<script lang="ts">
  import type { GameStatistics, PocketNumber } from '../engine/types';
  import { AMERICAN_WHEEL_SEQUENCE, getPocketColor, POCKET_ARC } from '../engine/wheelLayout';

  interface Props {
    statistics: GameStatistics;
  }

  let { statistics }: Props = $props();

  const countMap = $derived.by(() => {
    const map = new Map<PocketNumber, number>();
    for (const f of statistics.frequencies) {
      map.set(f.number, f.count);
    }
    return map;
  });

  const maxCount = $derived(Math.max(1, ...statistics.frequencies.map((f) => f.count)));
  const hotSet = $derived(new Set(statistics.hotNumbers.slice(0, 5).map((h) => h.number)));
  const coldSet = $derived(new Set(statistics.coldNumbers.slice(0, 5).map((c) => c.number)));

  function polar(cx: number, cy: number, r: number, angle: number): { x: number; y: number } {
    return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
  }

  function sectorPath(cx: number, cy: number, rInner: number, rOuter: number, start: number, end: number): string {
    const p1 = polar(cx, cy, rOuter, start);
    const p2 = polar(cx, cy, rOuter, end);
    const p3 = polar(cx, cy, rInner, end);
    const p4 = polar(cx, cy, rInner, start);
    return `M ${p1.x} ${p1.y} A ${rOuter} ${rOuter} 0 0 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rInner} ${rInner} 0 0 0 ${p4.x} ${p4.y} Z`;
  }

  const CX = 120;
  const CY = 120;
</script>

<div class="wheel-stats-box">
  <!-- Left Hot Numbers Column -->
  <div class="side-list side-list--hot">
    <span class="side-icon" title="Números calientes">🔥</span>
    {#each statistics.hotNumbers.slice(0, 5) as item}
      <span class="side-num side-num--{item.color} tabular">{item.number}</span>
    {/each}
  </div>

  <!-- Circular 38-Pocket Distribution SVG Wheel -->
  <svg viewBox="0 0 240 240" class="wheel-svg" aria-label="Gráfica circular de distribución en ruleta">
    <circle cx={CX} cy={CY} r="114" fill="#0d0e14" stroke="rgba(255, 210, 120, 0.25)" stroke-width="1" />
    <circle cx={CX} cy={CY} r="88" fill="#131620" stroke="rgba(255, 255, 255, 0.08)" stroke-width="1" />

    {#each AMERICAN_WHEEL_SEQUENCE as pocket, i}
      {@const centerAngle = -Math.PI / 2 + i * POCKET_ARC}
      {@const start = centerAngle - POCKET_ARC / 2}
      {@const end = centerAngle + POCKET_ARC / 2}
      {@const color = getPocketColor(pocket)}
      {@const fill = color === 'green' ? '#16a34a' : color === 'red' ? '#c81e1e' : '#1b1e28'}
      {@const count = countMap.get(pocket) ?? 0}
      {@const barLen = count === 0 ? 0 : 12 + (count / maxCount) * 62}
      {@const barColor =
        color === 'green'
          ? '#22c55e'
          : hotSet.has(pocket)
            ? '#ff6b1a'
            : coldSet.has(pocket)
              ? '#38bdf8'
              : '#cbd5e1'}
      {@const labelPos = polar(CX, CY, 101, centerAngle)}
      {@const rotDeg = (centerAngle * 180) / Math.PI + 90}

      <!-- Outer colored pocket sector -->
      <path d={sectorPath(CX, CY, 89, 113, start, end)} {fill} stroke="#0a0b10" stroke-width="0.8" />

      <!-- Inward radial frequency bar -->
      {#if barLen > 0}
        <path
          d={sectorPath(CX, CY, Math.max(18, 88 - barLen), 88, start + 0.02, end - 0.02)}
          fill={barColor}
          opacity="0.88"
        />
      {/if}

      <text
        x={labelPos.x}
        y={labelPos.y}
        fill="#ffffff"
        font-size={String(pocket).length > 1 ? '6.4' : '7.2'}
        font-weight="700"
        text-anchor="middle"
        dominant-baseline="central"
        transform="rotate({rotDeg}, {labelPos.x}, {labelPos.y})"
      >
        {pocket}
      </text>
    {/each}

    <!-- Center hub -->
    <circle cx={CX} cy={CY} r="18" fill="#0d0e14" stroke="rgba(255, 210, 120, 0.35)" stroke-width="1" />
    <text x={CX} y={CY - 3} fill="#ffe28a" font-size="8" font-weight="800" text-anchor="middle">
      {statistics.totalSpins}
    </text>
    <text x={CX} y={CY + 7} fill="#9ca3af" font-size="5.5" text-anchor="middle">GIROS</text>
  </svg>

  <!-- Right Cold Numbers Column -->
  <div class="side-list side-list--cold">
    <span class="side-icon" title="Números fríos">❄️</span>
    {#each statistics.coldNumbers.slice(0, 5) as item}
      <span class="side-num side-num--{item.color} tabular">{item.number}</span>
    {/each}
  </div>
</div>

<!-- Bottom Playtech-style 3-Color Split Bar -->
<div class="color-summary tabular">
  <div class="cs-labels">
    <span>{statistics.blackPct}%</span>
    <span>{statistics.greenPct}%</span>
    <span>{statistics.redPct}%</span>
  </div>
  <div class="cs-bar">
    <span class="cs-seg cs-seg--black" style:width="{Math.max(12, statistics.blackPct)}%">NEGRO</span>
    <span class="cs-seg cs-seg--green" style:width="{Math.max(10, statistics.greenPct)}%">0, 00</span>
    <span class="cs-seg cs-seg--red" style:width="{Math.max(12, statistics.redPct)}%">ROJO</span>
  </div>
</div>

<style>
  .wheel-stats-box {
    display: grid;
    grid-template-columns: 36px 1fr 36px;
    align-items: center;
    gap: 8px;
    padding: 8px 4px;
    border-radius: var(--radius-md);
    background: rgba(8, 9, 14, 0.85);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  .wheel-svg {
    width: 100%;
    max-width: 248px;
    margin: 0 auto;
    display: block;
  }

  .side-list {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
  }

  .side-icon {
    font-size: 15px;
    margin-bottom: 2px;
  }

  .side-num {
    font-size: 13px;
    font-weight: 800;
    line-height: 1;
  }

  .side-num--red { color: #ff3626; }
  .side-num--black { color: #ffffff; }
  .side-num--green { color: #24d164; }

  .color-summary {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 6px;
  }

  .cs-labels {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    font-weight: 700;
    color: var(--text-muted);
    padding: 0 4px;
  }

  .cs-bar {
    display: flex;
    height: 22px;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.14);
  }

  .cs-seg {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.06em;
    color: #ffffff;
    white-space: nowrap;
    overflow: hidden;
  }

  .cs-seg--black { background: #1e212b; }
  .cs-seg--green { background: #15803d; }
  .cs-seg--red { background: #c81e1e; }
</style>
