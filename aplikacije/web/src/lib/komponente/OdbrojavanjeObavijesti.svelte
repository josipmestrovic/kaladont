<script lang="ts">
  let { trajanjeMs }: { trajanjeMs: number } = $props();

  const trajanje = $derived(`${Math.max(1, trajanjeMs)}ms`);
</script>

<span
  class="odbrojavanje-obavijesti"
  style={`--trajanje-obavijesti: ${trajanje};`}
  aria-hidden="true"
>
  <span class="odbrojavanje-obavijesti__traka"></span>
</span>

<style>
  .odbrojavanje-obavijesti {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 1;
    display: block;
    height: 2px;
    overflow: hidden;
    background: color-mix(in srgb, currentColor 20%, transparent);
    pointer-events: none;
  }

  .odbrojavanje-obavijesti__traka {
    display: block;
    width: 100%;
    height: 100%;
    background: currentColor;
    transform-origin: left center;
    animation: odbrojavanje-obavijesti var(--trajanje-obavijesti) linear forwards;
  }

  @keyframes odbrojavanje-obavijesti {
    from {
      transform: scaleX(1);
    }
    to {
      transform: scaleX(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .odbrojavanje-obavijesti__traka {
      animation: none;
      transform: scaleX(1);
    }
  }
</style>