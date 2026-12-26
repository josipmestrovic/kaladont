<script lang="ts">
  import GumbPodijeli from '$lib/komponente/GumbPodijeli.svelte';

  let {
    putanjaRetry,
    putanjaTeze = null,
    natpisTeze = null,
    putanjaBrzeIgre,
    tekstDijeljenja,
    dijeljenjeOnemoguceno = false,
    onRetry,
    onTeza,
    onBrzaIgra,
    onPovratak,
  }: {
    putanjaRetry: string;
    putanjaTeze?: string | null;
    natpisTeze?: string | null;
    putanjaBrzeIgre: string;
    tekstDijeljenja: string;
    dijeljenjeOnemoguceno?: boolean;
    onRetry: (event: MouseEvent) => void;
    onTeza?: (event: MouseEvent) => void;
    onBrzaIgra: (event: MouseEvent) => void;
    onPovratak: (event: MouseEvent) => void;
  } = $props();
</script>

<div class="trening-zavrsetak-akcije" data-testid="trening-zavrsetak-akcije">
  <div class="trening-akcije-glavne">
    <a
      href={putanjaRetry}
      class="igraj-opet-gumb"
      data-testid="trening-retry"
      onclick={onRetry}
    >Odigraj još jedan trening</a>
    {#if putanjaTeze && natpisTeze && onTeza}
      <a
        href={putanjaTeze}
        class="sporedni-gumb"
        data-testid="trening-teza-tezina"
        onclick={onTeza}
      >{natpisTeze}</a>
    {/if}
  </div>
  <div class="trening-akcije-sporedne">
    <a
      href={putanjaBrzeIgre}
      class="tercijarni-gumb"
      data-testid="trening-brza-igra"
      onclick={onBrzaIgra}
    >Sad probaj protiv pravih igrača</a>
    <GumbPodijeli
      tekst={tekstDijeljenja}
      natpis="Podijeli rezultat"
      vrsta="partija"
      izvor="zavrsetak_treninga"
      onemogucen={dijeljenjeOnemoguceno}
    />
    <a
      href="/"
      class="tercijarni-gumb"
      data-testid="trening-povratak"
      onclick={onPovratak}
    >Povratak na odabir igre</a>
  </div>
</div>

<style>
  .trening-zavrsetak-akcije {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 24px;
  }

  .trening-akcije-glavne,
  .trening-akcije-sporedne {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .igraj-opet-gumb {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 48px;
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    text-decoration: none;
    padding: 12px 22px;
    border-radius: var(--radijus-kontrola);
    font-weight: 800;
  }

  .sporedni-gumb {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    background: transparent;
    border: 2px solid var(--boja-obrub-jaci);
    color: var(--boja-tekst-osnovni);
    text-decoration: none;
    padding: 10px 16px;
    border-radius: var(--radijus-kontrola);
    font-weight: 700;
  }

  .tercijarni-gumb {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    padding: 6px 0;
    border: 0;
    background: none;
    color: var(--boja-tekst-sekundarni);
    font: inherit;
    font-size: var(--tekst-mali);
    font-weight: 700;
    text-decoration: underline;
  }

  .trening-akcije-sporedne :global(.gumb-podijeli) {
    min-height: 40px;
    padding: 6px 14px;
    font-size: var(--tekst-mali);
    font-weight: 700;
  }

  @media (max-width: 719px) {
    .igraj-opet-gumb,
    .sporedni-gumb {
      width: 100%;
    }
  }
</style>
