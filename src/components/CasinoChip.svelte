<script lang="ts">
  interface Props {
    value: number;
    size?: 'sm' | 'md' | 'lg';
    selected?: boolean;
    disabled?: boolean;
    winning?: boolean;
    interactive?: boolean;
    onclick?: () => void;
  }

  let {
    value,
    size = 'md',
    selected = false,
    disabled = false,
    winning = false,
    interactive = false,
    onclick,
  }: Props = $props();

  const palette = $derived.by(() => {
    if (value >= 1000) {
      return { base: '#c49129', inner: '#e8c468', accent: '#181a20', text: '#16130b' };
    }
    if (value >= 500) {
      return { base: '#5f257a', inner: '#793599', accent: '#f0cf82', text: '#f9f4ea' };
    }
    if (value >= 100) {
      return { base: '#1a1c22', inner: '#282b34', accent: '#dfb75c', text: '#f5e4b4' };
    }
    if (value >= 25) {
      return { base: '#0f7344', inner: '#158f55', accent: '#f3d589', text: '#f8f5ec' };
    }
    if (value >= 5) {
      return { base: '#b21c25', inner: '#cc2933', accent: '#f7f1e1', text: '#fff9f0' };
    }
    return { base: '#dcd5c4', inner: '#efeae0', accent: '#2f3d4c', text: '#1c242d' };
  });

  const formattedValue = $derived.by(() => {
    if (value >= 10000) return `${Math.round(value / 1000)}K`;
    if (value >= 1000) {
      const k = value / 1000;
      return Number.isInteger(k) ? `${k}K` : `${k.toFixed(1)}K`;
    }
    return String(value);
  });

  const stackLayers = $derived(size === 'sm' ? Math.min(4, Math.max(1, Math.ceil(Math.log10(value + 1)))) : 1);
</script>

{#if interactive}
  <button
    type="button"
    class="chip chip--{size} chip--interactive"
    class:chip--selected={selected}
    class:chip--winning={winning}
    {disabled}
    style:--chip-base={palette.base}
    style:--chip-inner={palette.inner}
    style:--chip-accent={palette.accent}
    style:--chip-text={palette.text}
    aria-label="Ficha de {value} créditos"
    aria-pressed={selected}
    {onclick}
  >
    <span class="chip__ring">
      <span class="chip__center tabular">{formattedValue}</span>
    </span>
  </button>
{:else}
  <span
    class="chip-stack chip--{size}"
    class:chip--winning={winning}
    style:--chip-base={palette.base}
    style:--chip-inner={palette.inner}
    style:--chip-accent={palette.accent}
    style:--chip-text={palette.text}
    style:--stack-depth={stackLayers}
  >
    <span class="chip__ring">
      <span class="chip__center tabular">{formattedValue}</span>
    </span>
  </span>
{/if}

<style>
  .chip,
  .chip-stack {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    border: none;
    padding: 0;
    background: repeating-conic-gradient(
      from 0deg,
      var(--chip-base) 0deg 20deg,
      var(--chip-accent) 20deg 30deg
    );
    box-shadow:
      0 4px 10px rgba(0, 0, 0, 0.65),
      inset 0 1px 2px rgba(255, 255, 255, 0.35),
      inset 0 -2px 4px rgba(0, 0, 0, 0.45);
    transition:
      transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 0.18s ease,
      opacity 0.18s ease;
  }

  .chip--sm {
    width: 27px;
    height: 27px;
    font-size: 9px;
    box-shadow:
      0 calc(var(--stack-depth, 1) * 1.4px) 0 rgba(0, 0, 0, 0.55),
      0 5px 10px rgba(0, 0, 0, 0.72),
      inset 0 1px 1px rgba(255, 255, 255, 0.35);
  }

  .chip--md {
    width: 48px;
    height: 48px;
    font-size: 12px;
  }

  .chip--lg {
    width: 56px;
    height: 56px;
    font-size: 13px;
  }

  .chip__ring {
    width: 74%;
    height: 74%;
    border-radius: 50%;
    background: radial-gradient(circle at 32% 28%, var(--chip-inner), var(--chip-base));
    border: 1.5px dashed rgba(255, 255, 255, 0.42);
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.42);
  }

  .chip__center {
    color: var(--chip-text);
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1;
    text-shadow: 0 1px 1px rgba(0, 0, 0, 0.25);
  }

  .chip--interactive:hover:not(:disabled) {
    transform: translateY(-4px) scale(1.04);
    box-shadow:
      0 10px 20px rgba(0, 0, 0, 0.72),
      0 0 0 1.5px rgba(242, 213, 136, 0.55);
  }

  .chip--selected {
    transform: translateY(-8px) scale(1.08) !important;
    box-shadow:
      0 12px 24px rgba(0, 0, 0, 0.8),
      0 0 0 2.5px var(--gold-bright),
      0 0 18px rgba(242, 213, 136, 0.55) !important;
  }

  .chip--interactive:disabled {
    opacity: 0.32;
    filter: saturate(0.4);
  }

  .chip--winning {
    animation: pulseGold 1.1s ease-in-out infinite;
  }

  @media (max-width: 768px) {
    .chip--md {
      width: 40px;
      height: 40px;
      font-size: 10.5px;
    }

    .chip--sm {
      width: 23px;
      height: 23px;
      font-size: 8px;
    }
  }
</style>
