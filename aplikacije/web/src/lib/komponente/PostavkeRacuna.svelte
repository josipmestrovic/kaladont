<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { ApiGreska, api } from '$lib/api.js';
  import {
    dohvatiAuthKonfiguraciju,
    zapocniGoogleAutentikaciju,
  } from '$lib/auth-klijent.js';
  import {
    dohvatiAuthToken,
    prijediNaGostujucuSesiju,
    zapocniAuthPrijelaz,
  } from '$lib/identitet.js';
  import {
    tijeloDokazaRacuna,
    type PodaciRacunaZaPostavke,
  } from '$lib/postavke-racuna.js';
  import { osvjeziSocketIdentitet } from '$lib/socket.js';
  import GoogleAuthGumb from './GoogleAuthGumb.svelte';
  import UnosLozinke from './UnosLozinke.svelte';

  let {
    profil,
    povratniPut,
    onOsvjeziProfil = async () => {},
  }: {
    profil: PodaciRacunaZaPostavke;
    povratniPut: string;
    onOsvjeziProfil?: () => Promise<void>;
  } = $props();

  let googleOmogucen = $state(false);
  let googleKonfiguracijaUTijeku = $state(true);
  let googleUTijeku = $state(false);
  let greskaGoogle = $state<string | null>(null);
  let obavijestiIzdanja = $state(false);
  let obavijestiUcitane = $state(false);
  let obavijestiUTijeku = $state(false);
  let porukaObavijesti = $state<string | null>(null);

  onMount(async () => {
    try {
      const odgovor = await api<{ ukljuceno: boolean }>('/profil/obavijesti-izdanja');
      obavijestiIzdanja = odgovor.ukljuceno;
      obavijestiUcitane = true;
    } catch {
      porukaObavijesti = 'Postavka obavijesti trenutačno nije dostupna.';
    }
  });

  async function spremiObavijestiIzdanja(ukljuceno: boolean): Promise<void> {
    if (obavijestiUTijeku) return;
    obavijestiUTijeku = true;
    porukaObavijesti = null;
    const prije = obavijestiIzdanja;
    obavijestiIzdanja = ukljuceno;
    try {
      await api('/profil/obavijesti-izdanja', {
        method: 'POST',
        body: JSON.stringify({ ukljuceno }),
      });
    } catch (greska) {
      obavijestiIzdanja = prije;
      porukaObavijesti = greska instanceof Error ? greska.message : 'Spremanje nije uspjelo.';
    } finally {
      obavijestiUTijeku = false;
    }
  }

  let noviEmail = $state('');
  let lozinkaZaEmail = $state('');
  let emailUTijeku = $state(false);
  let porukaEmail = $state<string | null>(null);

  let trenutnaLozinka = $state('');
  let novaLozinka = $state('');
  let lozinkaUTijeku = $state(false);
  let porukaLozinka = $state<string | null>(null);

  let lozinkaZaBrisanje = $state('');
  let potvrdaBrisanja = $state(false);
  let brisanjeUTijeku = $state(false);
  let porukaBrisanja = $state<string | null>(null);

  const dokazEmaila = $derived(
    tijeloDokazaRacuna(profil.autentikacija, lozinkaZaEmail),
  );
  const dokazBrisanja = $derived(
    tijeloDokazaRacuna(profil.autentikacija, lozinkaZaBrisanje),
  );
  const mozeDodatiLozinku = $derived(
    profil.autentikacija.imaLozinku
      || profil.autentikacija.nedavnaGoogleProvjera,
  );
  const mozePodnijetiLozinku = $derived(
    novaLozinka.length >= 8
      && mozeDodatiLozinku
      && (
        !profil.autentikacija.imaLozinku
        || trenutnaLozinka.length > 0
      ),
  );

  onMount(() => {
    let aktivno = true;
    void (async () => {
      try {
        const konfiguracija = await dohvatiAuthKonfiguraciju();
        if (aktivno) googleOmogucen = konfiguracija.googleAuthOmogucen;
      } catch (greska) {
        if (aktivno) {
          greskaGoogle = greska instanceof Error
            ? greska.message
            : 'Google postavke trenutačno nisu dostupne.';
        }
      } finally {
        if (aktivno) googleKonfiguracijaUTijeku = false;
      }
    })();
    return () => {
      aktivno = false;
    };
  });

  function porukaGreske(greska: unknown, zadana: string): string {
    if (
      greska instanceof ApiGreska
      && greska.kod === 'POTREBNA_GOOGLE_REAUTENTIKACIJA'
    ) {
      return 'Potvrda Google identiteta više nije svježa. Pokreni ponovnu potvrdu i pokušaj opet.';
    }
    if (
      greska instanceof ApiGreska
      && greska.kod === 'POTREBNA_LOZINKA'
    ) {
      return 'Za ovu radnju upiši trenutnu lozinku.';
    }
    return greska instanceof Error ? greska.message : zadana;
  }

  async function otvoriGooglePotvrdu(): Promise<void> {
    if (googleUTijeku) return;
    googleUTijeku = true;
    greskaGoogle = null;
    try {
      const odrediste = await zapocniGoogleAutentikaciju({
        namjera: 'povezivanje',
        povratniPut,
      });
      window.location.assign(odrediste);
    } catch (greska) {
      greskaGoogle = greska instanceof Error
        ? greska.message
        : 'Google potvrda nije uspjela.';
      googleUTijeku = false;
    }
  }

  async function promijeniEmail(event: SubmitEvent) {
    event.preventDefault();
    if (emailUTijeku || !dokazEmaila) return;
    emailUTijeku = true;
    porukaEmail = null;
    try {
      const odgovor = await api<{
        slanjeEmaila: 'poslano' | 'nepotvrdeno';
      }>('/profil/email', {
        method: 'PUT',
        body: JSON.stringify({
          noviEmail,
          ...dokazEmaila,
        }),
      });
      lozinkaZaEmail = '';
      await goto(
        odgovor.slanjeEmaila === 'nepotvrdeno'
          ? '/potvrdi-email?slanje=nepotvrdeno'
          : '/potvrdi-email',
      );
    } catch (greska) {
      porukaEmail = porukaGreske(greska, 'Neuspjela promjena emaila.');
    } finally {
      emailUTijeku = false;
    }
  }

  async function promijeniLozinku(event: SubmitEvent) {
    event.preventDefault();
    if (lozinkaUTijeku || !mozePodnijetiLozinku) return;
    lozinkaUTijeku = true;
    porukaLozinka = null;
    try {
      await api('/profil/lozinka', {
        method: 'PUT',
        body: JSON.stringify({
          ...(profil.autentikacija.imaLozinku
            ? { trenutnaLozinka }
            : {}),
          novaLozinka,
        }),
      });
      trenutnaLozinka = '';
      novaLozinka = '';
      porukaLozinka = profil.autentikacija.imaLozinku
        ? 'Lozinka uspješno promijenjena.'
        : 'Lokalna lozinka uspješno dodana.';
      try {
        await onOsvjeziProfil();
      } catch {
        porukaLozinka =
          'Promjena lozinke je spremljena, ali profil nije osvježen. Osvježi stranicu prije nastavka.';
      }
    } catch (greska) {
      porukaLozinka = porukaGreske(greska, 'Neuspjela promjena lozinke.');
    } finally {
      lozinkaUTijeku = false;
    }
  }

  async function obrisiRacun(event: SubmitEvent) {
    event.preventDefault();
    if (
      brisanjeUTijeku
      || !potvrdaBrisanja
      || !dokazBrisanja
    ) return;
    brisanjeUTijeku = true;
    porukaBrisanja = null;
    const prethodniToken = dohvatiAuthToken();
    const zavrsiPrijelaz = zapocniAuthPrijelaz();
    try {
      await api('/profil/racun', {
        method: 'DELETE',
        body: JSON.stringify({
          potvrdi: true,
          ...dokazBrisanja,
        }),
      });
      const prebaceno = await prijediNaGostujucuSesiju(prethodniToken);
      if (!prebaceno) {
        porukaBrisanja =
          'Račun je obrisan, ali je drugi tab već promijenio identitet. Osvježi ovu karticu.';
        return;
      }
      void osvjeziSocketIdentitet().catch((greska) => {
        console.error('Osvježavanje socketa nakon brisanja računa nije uspjelo.', greska);
      });
      window.dispatchEvent(
        new CustomEvent('kaladont:identitet-promijenjen'),
      );
      await goto('/', { replaceState: true });
    } catch (greska) {
      porukaBrisanja = greska instanceof ApiGreska
        ? porukaGreske(greska, 'Račun nije obrisan.')
        : greska instanceof Error
          ? `Račun je možda obrisan, ali završetak prijelaza nije uspio: ${greska.message}`
          : 'Račun je možda obrisan, ali završetak prijelaza nije uspio. Osvježi karticu.';
    } finally {
      zavrsiPrijelaz();
      lozinkaZaBrisanje = '';
      brisanjeUTijeku = false;
    }
  }
</script>

<div class="postavke-racuna">
  <section class="sekcija">
    <h3>Obavijesti o izdanjima</h3>
    <p class="podtekst">Email kad izađe novo izdanje Kaladonta. Ne utječe na potvrdu emaila ni reset lozinke.</p>
    <label>
      <input
        type="checkbox"
        checked={obavijestiIzdanja}
        disabled={!obavijestiUcitane || obavijestiUTijeku}
        onchange={(event) => {
          const polje = event.currentTarget;
          if (polje instanceof HTMLInputElement) void spremiObavijestiIzdanja(polje.checked);
        }}
      />
      Želim email o novim izdanjima
    </label>
    {#if porukaObavijesti}
      <p class="napomena" role="alert">{porukaObavijesti}</p>
    {/if}
  </section>
  <section class="sekcija">
    <h3>Google račun</h3>
    {#if profil.autentikacija.googlePovezan}
      <p class="podtekst">Google račun je povezan s ovim Kaladont profilom.</p>
      {#if profil.autentikacija.nedavnaGoogleProvjera}
        <p class="uspjesno">Google identitet je upravo potvrđen.</p>
      {/if}
    {:else}
      <p class="podtekst">
        Povezivanje je izričito i ne mijenja ID igrača, rang, XP ni napredak.
      </p>
    {/if}

    {#if googleOmogucen}
      <GoogleAuthGumb
        ucitavanje={googleUTijeku}
        disabled={googleKonfiguracijaUTijeku}
        tekst={profil.autentikacija.googlePovezan
          ? 'Ponovno potvrdi Google račun'
          : 'Poveži Google račun'}
        tekstUcitavanja="Otvaram Google potvrdu…"
        onKlik={otvoriGooglePotvrdu}
      />
    {:else if !googleKonfiguracijaUTijeku}
      <p class="napomena">
        Google povezivanje trenutačno nije omogućeno. Postojeći način prijave i oporavak emailom ostaju dostupni.
      </p>
    {/if}
    {#if greskaGoogle}<p class="greska" role="alert">{greskaGoogle}</p>{/if}
  </section>

  <section class="sekcija">
    <h3>Promjena email adrese</h3>
    <p class="podtekst">Trenutni email: <strong>{profil.email ?? 'nije postavljen'}</strong></p>
    {#if profil.emailNaCekanju}
      <p class="napomena">Čeka potvrdu: <strong>{profil.emailNaCekanju}</strong></p>
    {/if}
    <form onsubmit={promijeniEmail} class="forma">
      <label class="labela">
        Novi email
        <input
          type="email"
          bind:value={noviEmail}
          required
          autocomplete="email"
          placeholder="novi@email.com"
        />
      </label>
      {#if profil.autentikacija.imaLozinku}
        <UnosLozinke
          bind:vrijednost={lozinkaZaEmail}
          oznaka="Trenutna lozinka (za potvrdu)"
          placeholder="Trenutna lozinka"
          autocomplete="current-password"
          required={!profil.autentikacija.nedavnaGoogleProvjera}
        />
      {:else if profil.autentikacija.nedavnaGoogleProvjera}
        <p class="uspjesno">Google potvrda je svježa i može potvrditi promjenu.</p>
      {:else}
        <p class="napomena">Za promjenu emaila najprije ponovno potvrdi povezani Google račun.</p>
      {/if}
      <button
        type="submit"
        class="spremnik-gumb"
        disabled={emailUTijeku || !noviEmail || !dokazEmaila}
      >
        {emailUTijeku ? 'Šaljem potvrdu…' : 'Promijeni email'}
      </button>
    </form>
    {#if porukaEmail}<p class="obavijest greska" role="alert">{porukaEmail}</p>{/if}
  </section>

  <section class="sekcija">
    <h3>{profil.autentikacija.imaLozinku ? 'Promjena lozinke' : 'Dodaj lokalnu lozinku'}</h3>
    {#if !profil.autentikacija.imaLozinku}
      <p class="podtekst">
        Lokalna lozinka omogućuje prijavu i oporavak i kad Google nije dostupan.
      </p>
    {/if}
    <form onsubmit={promijeniLozinku} class="forma">
      {#if profil.autentikacija.imaLozinku}
        <UnosLozinke
          bind:vrijednost={trenutnaLozinka}
          oznaka="Trenutna lozinka"
          placeholder="Trenutna lozinka"
          autocomplete="current-password"
        />
      {:else if profil.autentikacija.nedavnaGoogleProvjera}
        <p class="uspjesno">Google potvrda je svježa; dodatni unos stare lozinke nije potreban.</p>
      {:else}
        <p class="napomena">
          Najprije ponovno potvrdi Google račun ili zatraži link za oporavak lozinke na potvrđeni email.
        </p>
        <a class="tekstualna-poveznica" href="/zaboravljena-lozinka">Pošalji link za oporavak</a>
      {/if}
      <UnosLozinke
        bind:vrijednost={novaLozinka}
        oznaka="Nova lozinka (min. 8 znakova)"
        placeholder="Nova lozinka"
        najmanjaDuljina={8}
        autocomplete="new-password"
      />
      <button
        type="submit"
        class="spremnik-gumb"
        disabled={lozinkaUTijeku || !mozePodnijetiLozinku}
      >
        {lozinkaUTijeku
          ? 'Spremam…'
          : profil.autentikacija.imaLozinku
            ? 'Promijeni lozinku'
            : 'Dodaj lozinku'}
      </button>
    </form>
    {#if porukaLozinka}
      <p
        class="obavijest"
        class:greska={!porukaLozinka.includes('uspješno')}
        aria-live="polite"
      >{porukaLozinka}</p>
    {/if}
  </section>

  <section class="sekcija opasno">
    <h3>Brisanje računa</h3>
    <p class="podtekst">
      Račun se anonimizira, privatni auth podaci i aktivne sesije brišu se, a prethodni progres više nije povezan s tvojim identitetom.
    </p>
    <form onsubmit={obrisiRacun} class="forma">
      {#if profil.autentikacija.imaLozinku}
        <UnosLozinke
          bind:vrijednost={lozinkaZaBrisanje}
          oznaka="Trenutna lozinka (za brisanje)"
          placeholder="Trenutna lozinka"
          autocomplete="current-password"
          required={!profil.autentikacija.nedavnaGoogleProvjera}
        />
      {:else if !profil.autentikacija.nedavnaGoogleProvjera}
        <p class="napomena">Za brisanje najprije ponovno potvrdi povezani Google račun.</p>
      {:else}
        <p class="uspjesno">Google potvrda je svježa i može potvrditi brisanje.</p>
      {/if}
      <label class="potvrda-brisanja">
        <input type="checkbox" bind:checked={potvrdaBrisanja} />
        <span>Razumijem da ovog računa nije moguće vratiti starim tokenom ili Google prijavom.</span>
      </label>
      <button
        type="submit"
        class="gumb-opasan"
        disabled={brisanjeUTijeku || !potvrdaBrisanja || !dokazBrisanja}
      >
        {brisanjeUTijeku ? 'Brišem račun…' : 'Trajno obriši račun'}
      </button>
    </form>
    {#if porukaBrisanja}<p class="obavijest greska" role="alert">{porukaBrisanja}</p>{/if}
  </section>
</div>

<style>
  .postavke-racuna {
    display: grid;
    gap: 18px;
  }

  .sekcija {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 20px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica);
    background: var(--boja-povrsina);
    box-shadow: var(--sjena-suptilna);
  }

  h3 {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: var(--naslov-3);
  }

  .podtekst,
  .napomena,
  .uspjesno,
  .obavijest {
    margin: 0;
    font-size: var(--tekst-sitni);
  }

  .podtekst,
  .napomena {
    color: var(--boja-tekst-sekundarni);
  }

  .uspjesno {
    color: var(--boja-uspjeh-tekst, var(--boja-tekst-naslov));
    font-weight: 700;
  }

  .forma {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .labela {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: var(--tekst-sitni);
    font-weight: 600;
  }

  input[type='email'] {
    width: 100%;
    padding: 10px 14px;
    border: 2px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica);
    background: var(--boja-povrsina-3);
    color: var(--boja-tekst-osnovni);
    font-size: 16px;
  }

  .spremnik-gumb,
  .gumb-opasan {
    align-self: flex-start;
    padding: 10px 20px;
    border: 0;
    border-radius: var(--radijus-kontrola);
    font: inherit;
    font-size: var(--tekst-sitni);
    font-weight: 700;
    cursor: pointer;
  }

  .spremnik-gumb {
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
  }

  .gumb-opasan {
    background: var(--boja-poraz-pozadina, #e4572e);
    color: var(--boja-poraz-tekst, #201b17);
  }

  .spremnik-gumb:disabled,
  .gumb-opasan:disabled {
    cursor: default;
    opacity: 0.5;
  }

  .tekstualna-poveznica {
    align-self: flex-start;
    color: var(--boja-akcent);
    font-weight: 700;
  }

  .potvrda-brisanja {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    font-size: var(--tekst-sitni);
  }

  .potvrda-brisanja input {
    margin-top: 0.15rem;
  }

  .opasno {
    border-color: color-mix(in srgb, var(--boja-poraz-tekst, #8b2e20) 50%, transparent);
  }

  .greska {
    color: var(--boja-poraz-tekst);
    font-weight: 700;
  }

  @media (min-width: 760px) {
    .postavke-racuna {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: stretch;
    }

    .opasno {
      grid-column: 1 / -1;
    }
  }
</style>
