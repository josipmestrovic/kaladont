<script lang="ts">
  let {
    tekst = 'Čekaš red',
    animirajUvijek = false,
    prikaziTocke = true,
  }: {
    tekst?: string;
    animirajUvijek?: boolean;
    prikaziTocke?: boolean;
  } = $props();
</script>

<span class="cekanje-reda" class:animiraj-uvijek={animirajUvijek} aria-hidden="true">
  <span>{tekst}</span>
  {#if prikaziTocke}
  <span class="cekanje-reda__tocke">
    <span class="cekanje-reda__tocka">.</span>
    <span class="cekanje-reda__tocka">.</span>
    <span class="cekanje-reda__tocka">.</span>
  </span>
  {/if}
</span>

<style>
  .cekanje-reda {
    display: inline-flex;
    align-items: baseline;
    white-space: nowrap;
  }

  .cekanje-reda__tocke {
    display: inline-flex;
  }

  .cekanje-reda__tocka {
    opacity: 0;
    animation: cekanje-reda-tocka 1.2s ease-in-out infinite;
  }

  .cekanje-reda__tocka:nth-child(2) {
    animation-delay: 160ms;
  }

  .cekanje-reda__tocka:nth-child(3) {
    animation-delay: 320ms;
  }

  @keyframes cekanje-reda-tocka {
    0%,
    18%,
    72%,
    100% {
      opacity: 0;
    }
    30%,
    60% {
      opacity: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .cekanje-reda__tocka {
      opacity: 1;
      animation: none;
    }

    .cekanje-reda.animiraj-uvijek .cekanje-reda__tocka {
      opacity: 0;
      animation: cekanje-reda-tocka 1.2s ease-in-out infinite;
    }

    .cekanje-reda.animiraj-uvijek .cekanje-reda__tocka:nth-child(2) {
      animation-delay: 160ms;
    }

    .cekanje-reda.animiraj-uvijek .cekanje-reda__tocka:nth-child(3) {
      animation-delay: 320ms;
    }
  }
</style>
