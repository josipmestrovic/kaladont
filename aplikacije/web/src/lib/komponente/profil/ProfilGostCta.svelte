<script lang="ts">
  import type { RazinaCtaGostaProfila } from '$lib/profil-prazan.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let { razina }: { razina: Exclude<RazinaCtaGostaProfila, 'nema'> } = $props();

  const jaki = $derived(razina === 'jaki');
</script>

<div class={['gost-upozorenje', { jaki }]} data-testid="profil-gost-cta" data-razina={razina}>
  <div class="upozorenje-sadrzaj">
    <p>
      <strong>Igraš kao gost.</strong>
      {#if jaki}
        Imaš napredak koji vrijedi sačuvati. Registracijom ostaje i na drugim uređajima.
      {:else}
        Ovi podaci su privremeno spremljeni u ovom pregledniku i mogu biti izgubljeni brisanjem kolačića.
      {/if}
    </p>
    <a
      href="/registracija"
      class="cta-gumb"
      onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'profil' })}
    >{jaki ? 'Sačuvaj svoj napredak' : 'Sačuvaj napredak'}</a>
  </div>
</div>

<style>
  .gost-upozorenje {
    background: var(--boja-zlato-pozadina);
    border: 2px solid var(--boja-zlato-obrub);
    border-radius: var(--radijus-kartica);
    padding: 16px 20px;
  }
  .gost-upozorenje.jaki {
    border-width: 3px;
  }
  .upozorenje-sadrzaj {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }
  .upozorenje-sadrzaj p { margin: 0; color: var(--boja-zlato-tekst); }
  .cta-gumb {
    display: inline-block;
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font-weight: 700;
    text-decoration: none;
    padding: 10px 20px;
    border-radius: var(--radijus-kontrola);
    font-size: var(--tekst-sitni);
  }
  .gost-upozorenje.jaki .cta-gumb {
    padding: 12px 22px;
    font-size: var(--tekst-mali);
  }
</style>
