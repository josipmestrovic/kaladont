<script lang="ts">
  import { onMount } from 'svelte';
  import { jeRegistriranKorisnik } from '$lib/identitet.js';
  import type { MogucnostiRacuna } from '$lib/postavke-racuna.js';
  import { osigurajProfil, stanjeProfila } from '$lib/stanje-profila.svelte.js';
  import AudioKontrola from './AudioKontrola.svelte';
  import PostavkeRacuna from './PostavkeRacuna.svelte';
  import KontrolePristupacnosti from './KontrolePristupacnosti.svelte';
  import PrekidacTeme from './PrekidacTeme.svelte';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  interface Profil {
    vrsta: 'gost' | 'registriran' | 'admin';
    email: string | null;
    emailNaCekanju: string | null;
    emailPotvrdjen: boolean;
    autentikacija: MogucnostiRacuna;
  }

  const profil = $derived(
    stanjeProfila.potpun
      ? stanjeProfila.profil as Profil | null
      : null,
  );
  const greska = $derived(
    stanjeProfila.status === 'greska'
      ? 'Neuspjelo dohvaćanje profilnih podataka.'
      : null,
  );
  const registriran = $derived(
    profil ? profil.vrsta !== 'gost' : jeRegistriranKorisnik(),
  );

  onMount(() => {
    void osigurajProfil();
  });

  async function osvjeziProfil() {
    await osigurajProfil({ forsaj: true });
  }
</script>

<section id="postavke" class="postavke-prikaz" aria-labelledby="postavke-naslov">
  <h2 id="postavke-naslov">Postavke</h2>
  <div class="red-postavki">
    <section class="sekcija">
      <h3>Zvuk i glasnoća</h3>
      <div class="zvuk-okvir"><AudioKontrola /></div>
    </section>

    <section class="sekcija">
      <h3>Izgled</h3>
      <PrekidacTeme />
    </section>
  </div>

  {#if !registriran}
    <div class="red-postavki">
      <section class="sekcija">
        <h3>Pristupačnost</h3>
        <KontrolePristupacnosti ugradeno />
      </section>

      <section class="sekcija gost-napomena">
        <h3>Dodatne postavke računa</h3>
        <p>Igraš kao gost. Za promjenu email adrese ili lozinke registriraj svoj račun.</p>
        <a
          href="/registracija"
          class="cta-gumb"
          onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'profil' })}
        >Registriraj se</a>
      </section>
    </div>
  {:else if greska}
    <section class="sekcija">
      <h3>Pristupačnost</h3>
      <KontrolePristupacnosti ugradeno />
    </section>
    <p role="alert" class="greska">{greska}</p>
  {:else if profil}
    <div class="red-postavki">
      <section class="sekcija">
        <h3>Pristupačnost</h3>
        <KontrolePristupacnosti ugradeno />
      </section>

      <section class="sekcija" id="avatar">
        <h3>Prilagodi avatar</h3>
        <p class="podtekst">Sastavi svoj personalizirani avatar u zasebnom editoru.</p>
        <a
          href="/profil/avatar"
          class="spremnik-gumb"
          onclick={() =>
            zabiljeziUmamiDogadjaj('avatar-uredjivanje-otvoreno', { izvor: 'profil' })}
        >Uredi avatar</a>
      </section>
    </div>

    <PostavkeRacuna
      {profil}
      povratniPut="/profil?tab=postavke#pregled"
      onOsvjeziProfil={osvjeziProfil}
    />
  {:else}
    <section class="sekcija">
      <h3>Pristupačnost</h3>
      <KontrolePristupacnosti ugradeno />
    </section>
  {/if}
</section>

<style>
  .postavke-prikaz { max-width: 560px; padding: 8px 0 48px; display: flex; flex-direction: column; gap: 18px; }
  h2 { margin: 0 0 4px; font-family: var(--font-naslov); font-size: var(--naslov-2); }
  h3 { margin: 0; font-family: var(--font-naslov); font-size: var(--naslov-3); }
  .red-postavki { display: flex; flex-direction: column; gap: 18px; }
  .sekcija { display: flex; flex-direction: column; gap: 12px; padding: 20px; border: 1px solid var(--boja-obrub); border-radius: var(--radijus-kartica); background: var(--boja-povrsina); box-shadow: var(--sjena-suptilna); }
  .zvuk-okvir { padding: 4px 0; }
  .gost-napomena { border-color: var(--boja-zlato-obrub); background: var(--boja-zlato-pozadina); }
  .gost-napomena p, .podtekst { margin: 0; color: var(--boja-tekst-sekundarni); }
  .cta-gumb, .spremnik-gumb { align-self: flex-start; padding: 10px 20px; border: 0; border-radius: var(--radijus-kontrola); background: var(--boja-cta-pozadina); color: var(--boja-cta-tekst); font: inherit; font-size: var(--tekst-sitni); font-weight: 700; text-decoration: none; cursor: pointer; }
  .greska { margin: 0; color: var(--boja-isticanje-tekst); font-weight: 700; }

  @media (min-width: 1000px) {
    .postavke-prikaz { max-width: 920px; }
    .red-postavki {
      flex-direction: row;
      align-items: stretch;
      gap: 28px;
    }
    .red-postavki > .sekcija {
      flex: 1 1 0;
      min-width: 0;
    }
  }
</style>
