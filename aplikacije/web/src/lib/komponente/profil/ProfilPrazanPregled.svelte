<script lang="ts">
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let {
    vlasnik = false,
    imaNapredakIzvanJavnih = false,
  }: {
    vlasnik?: boolean;
    imaNapredakIzvanJavnih?: boolean;
  } = $props();
</script>

<section class="prazan-pregled" aria-labelledby="prazan-pregled-naslov" data-testid="profil-prazan-pregled">
  {#if vlasnik}
    <h2 id="prazan-pregled-naslov">
      {imaNapredakIzvanJavnih ? 'Javne igre još nisu krenule' : 'Odigraj svoju prvu igru'}
    </h2>
    <p>
      {#if imaNapredakIzvanJavnih}
        Imaš napredak iz treninga, izazova ili privatne igre. Rang, Kaladont DNK i rekordi Brze igre pune se javnim partijama.
      {:else}
        Profil će se napuniti čim odigraš prvu javnu igru. Možeš krenuti odmah, bez čekanja.
      {/if}
    </p>
    <a
      href="/?igraj=1"
      class="cta-prva-igra"
      data-testid="profil-prazan-cta"
      onclick={() => zabiljeziUmamiDogadjaj('mod-klik', { mod: 'brza_igra', izvor: 'profil' })}
    >Odigraj prvu igru</a>
  {:else}
    <h2 id="prazan-pregled-naslov">Još nema javnih igara</h2>
    <p>Ovaj igrač još nije odigrao javnu partiju, pa rang, DNK i rekordi još nisu dostupni.</p>
  {/if}
</section>

<style>
  .prazan-pregled {
    display: grid;
    gap: 12px;
    padding: 20px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica, 8px);
    background: var(--boja-povrsina);
  }
  h2 {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: 1.45rem;
  }
  p {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    line-height: 1.45;
  }
  .cta-prva-igra {
    justify-self: start;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 48px;
    padding: 12px 22px;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font-weight: 800;
    text-decoration: none;
  }
  .cta-prva-igra:focus-visible {
    outline: 2px solid var(--boja-fokus);
    outline-offset: 2px;
  }
  @media (max-width: 999px) {
    .cta-prva-igra { width: 100%; }
  }
</style>
