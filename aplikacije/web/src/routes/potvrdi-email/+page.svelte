<script lang="ts">
  import { goto } from '$app/navigation';
  import { onDestroy, onMount } from 'svelte';
  import { page } from '$app/stores';
  import { ApiGreska, api, apiSAuthTokenom } from '$lib/api.js';
  import {
    dohvatiStatusRegistracije,
    jeKljucRevizijeRegistracije,
    ponovnoPosaljiPotvrduRegistracije,
    type StatusRegistracijeNaCekanju,
  } from '$lib/auth-klijent.js';
  import {
    dohvatiAuthToken,
    imaRegistriraniSesijskiToken,
    jeAuthKljucPohrane,
    prijediNaGostujucuSesiju,
    zapocniAuthPrijelaz,
  } from '$lib/identitet.js';
  import { osvjeziSocketIdentitet } from '$lib/socket.js';

  interface Profil {
    email: string | null;
    emailNaCekanju: string | null;
    emailPotvrdjen: boolean;
    vrsta: 'gost' | 'registriran' | 'admin';
  }

  let profil = $state<Profil | null>(null);
  let pending = $state<Extract<StatusRegistracijeNaCekanju, { aktivan: true }> | null>(null);
  let poruka = $state<string | null>(null);
  let greska = $state<string | null>(null);
  let ucitavanje = $state(true);
  let saljeSe = $state(false);
  let cooldownMs = $state(0);
  let cooldownTimer: ReturnType<typeof setInterval> | null = null;
  let generacijaZahtjeva = 0;
  let generacijaAkcije = 0;

  const tekStigao = $derived($page.url.searchParams.get('dobrodosao') === '1');
  const slanjeNepotvrdeno = $derived(
    $page.url.searchParams.get('slanje') === 'nepotvrdeno',
  );
  const slanjeOdbijeno = $derived(
    $page.url.searchParams.get('slanje') === 'odbijeno',
  );
  const emailZaPotvrdu = $derived(
    pending?.maskiraniEmail ?? profil?.emailNaCekanju ?? profil?.email ?? '',
  );
  const cooldownSekundi = $derived(Math.ceil(cooldownMs / 1000));
  const smijePonovnoPoslati = $derived.by(() => {
    if (!pending) return true;
    return pending.smijeResendati
      || (pending.resendCooldownMs > 0 && cooldownMs === 0);
  });

  async function ucitajStanje(): Promise<void> {
    const mojZahtjev = ++generacijaZahtjeva;
    const authTokenPriPocetku = dohvatiAuthToken();
    ucitavanje = true;
    greska = null;
    poruka = null;
    try {
      if (imaRegistriraniSesijskiToken()) {
        pending = null;
        const { tijelo: ucitaniProfil, authToken } = await apiSAuthTokenom<Profil>('/profil');
        if (
          mojZahtjev !== generacijaZahtjeva
          || authToken !== dohvatiAuthToken()
        ) {
          if (mojZahtjev === generacijaZahtjeva) {
            queueMicrotask(() => {
              if (mojZahtjev === generacijaZahtjeva) void ucitajStanje();
            });
          }
          return;
        }
        if (ucitaniProfil.vrsta === 'gost') {
          void goto('/registracija', { replaceState: true });
          return;
        }
        profil = ucitaniProfil;
        if (profil.emailPotvrdjen && !profil.emailNaCekanju) {
          void goto('/', { replaceState: true });
        }
        return;
      }
      const status = await dohvatiStatusRegistracije();
      if (
        mojZahtjev !== generacijaZahtjeva
        || authTokenPriPocetku !== dohvatiAuthToken()
      ) {
        if (mojZahtjev === generacijaZahtjeva) {
          queueMicrotask(() => {
            if (mojZahtjev === generacijaZahtjeva) void ucitajStanje();
          });
        }
        return;
      }
      if (status.aktivan) {
        pending = status;
        profil = null;
        cooldownMs = status.resendCooldownMs;
        if (status.emailPotvrdjen) {
          void goto('/dovrsi-registraciju', { replaceState: true });
        }
        return;
      }

      pending = null;
      const { tijelo: ucitaniProfil, authToken } = await apiSAuthTokenom<Profil>('/profil');
      if (
        mojZahtjev !== generacijaZahtjeva
        || authToken !== dohvatiAuthToken()
      ) {
        if (mojZahtjev === generacijaZahtjeva) {
          queueMicrotask(() => {
            if (mojZahtjev === generacijaZahtjeva) void ucitajStanje();
          });
        }
        return;
      }
      if (ucitaniProfil.vrsta === 'gost') {
        void goto('/registracija', { replaceState: true });
        return;
      }
      profil = ucitaniProfil;
      if (profil.emailPotvrdjen && !profil.emailNaCekanju) {
        void goto('/', { replaceState: true });
      }
    } catch (razlog) {
      if (mojZahtjev !== generacijaZahtjeva) return;
      greska = razlog instanceof Error
        ? razlog.message
        : 'Stanje potvrde emaila nije dostupno.';
    } finally {
      if (mojZahtjev === generacijaZahtjeva) ucitavanje = false;
    }
  }

  onMount(() => {
    void ucitajStanje();
    const naIdentitet = () => {
      generacijaAkcije += 1;
      profil = null;
      pending = null;
      greska = null;
      poruka = null;
      cooldownMs = 0;
      saljeSe = false;
      void ucitajStanje();
    };
    const naPohranu = (dogadaj: StorageEvent) => {
      if (
        jeAuthKljucPohrane(dogadaj.key)
        || jeKljucRevizijeRegistracije(dogadaj.key)
      ) naIdentitet();
    };
    window.addEventListener('kaladont:identitet-promijenjen', naIdentitet);
    window.addEventListener('storage', naPohranu);
    cooldownTimer = setInterval(() => {
      if (cooldownMs > 0) cooldownMs = Math.max(0, cooldownMs - 1_000);
    }, 1_000);
    return () => {
      generacijaZahtjeva += 1;
      generacijaAkcije += 1;
      window.removeEventListener('kaladont:identitet-promijenjen', naIdentitet);
      window.removeEventListener('storage', naPohranu);
    };
  });

  onDestroy(() => {
    if (cooldownTimer) clearInterval(cooldownTimer);
  });

  function preostaloMsIzGreske(razlog: unknown): number | null {
    if (!(razlog instanceof ApiGreska)) return null;
    const vrijednost = razlog.tijelo.preostaloMs;
    return typeof vrijednost === 'number' ? vrijednost : null;
  }

  async function ponovnoPosalji(): Promise<void> {
    if (saljeSe || !smijePonovnoPoslati) return;
    const mojaAkcija = ++generacijaAkcije;
    const authTokenZaZahtjev = dohvatiAuthToken();
    const pendingZaZahtjev = pending;
    saljeSe = true;
    poruka = null;
    greska = null;
    try {
      if (pending) {
        if (!pendingZaZahtjev) return;
        const odgovor = await ponovnoPosaljiPotvrduRegistracije(
          pendingZaZahtjev.registracijaId,
        );
        if (mojaAkcija !== generacijaAkcije) return;
        if (authTokenZaZahtjev !== dohvatiAuthToken()) {
          void ucitajStanje();
          return;
        }
        const statusNakon = await dohvatiStatusRegistracije();
        if (mojaAkcija !== generacijaAkcije) return;
        if (authTokenZaZahtjev !== dohvatiAuthToken()) {
          void ucitajStanje();
          return;
        }
        if (
          !statusNakon.aktivan
          || statusNakon.registracijaId !== odgovor.registracijaId
          || statusNakon.registracijaId !== pendingZaZahtjev?.registracijaId
        ) {
          pending = statusNakon.aktivan ? statusNakon : null;
          profil = null;
          cooldownMs = statusNakon.aktivan ? statusNakon.resendCooldownMs : 0;
          greska = 'Stanje registracije promijenilo se. Provjeri prikazanu email adresu i pokušaj ponovno.';
          return;
        }
        pending = statusNakon;
        cooldownMs = statusNakon.resendCooldownMs;
        if (statusNakon.emailPotvrdjen) {
          void goto('/dovrsi-registraciju', { replaceState: true });
          return;
        }
        poruka = odgovor.slanjeEmaila === 'nepotvrdeno'
          ? 'Slanje nove potvrde nije potvrđeno. Provjeri inbox; ako poruka ne stigne, pokušaj ponovno nakon isteka ograničenja.'
          : 'Nova potvrda je poslana.';
      } else {
        const odgovor = await api<{
          poruka: string;
          slanjeEmaila: 'poslano' | 'nepotvrdeno';
        }>(
          '/racuni/ponovno-poslati-potvrdu',
          { method: 'POST' },
        );
        if (mojaAkcija !== generacijaAkcije) return;
        if (authTokenZaZahtjev !== dohvatiAuthToken()) {
          void ucitajStanje();
          return;
        }
        poruka = odgovor.poruka;
      }
    } catch (razlog) {
      if (mojaAkcija !== generacijaAkcije) return;
      if (authTokenZaZahtjev !== dohvatiAuthToken()) {
        void ucitajStanje();
        return;
      }
      if (
        razlog instanceof ApiGreska
        && razlog.kod === 'PENDING_PROMIJENJEN'
      ) {
        pending = null;
        cooldownMs = 0;
        void ucitajStanje();
        return;
      }
      const preostalo = preostaloMsIzGreske(razlog);
      if (preostalo !== null) cooldownMs = preostalo;
      greska = razlog instanceof Error
        ? razlog.message
        : 'Ponovno slanje nije uspjelo.';
    } finally {
      if (mojaAkcija === generacijaAkcije) {
        saljeSe = false;
      }
    }
  }

  async function igrajKaoGost(): Promise<void> {
    if (pending) {
      void goto('/');
      return;
    }
    saljeSe = true;
    greska = null;
    const ocekivaniToken = dohvatiAuthToken();
    const zavrsiPrijelaz = zapocniAuthPrijelaz();
    try {
      await api('/racuni/odjava', { method: 'POST' });
      const prebaceno = await prijediNaGostujucuSesiju(ocekivaniToken);
      if (!prebaceno) {
        throw new Error('Identitet je promijenjen u drugoj kartici. Osvježi ovu stranicu.');
      }
      void osvjeziSocketIdentitet().catch((razlog) => {
        console.error('Osvježavanje socketa nakon odjave nije uspjelo.', razlog);
      });
      window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
      void goto('/');
    } catch (razlog) {
      greska = razlog instanceof Error
        ? `Odjava nije završena: ${razlog.message}`
        : 'Odjava nije završena. Pokušaj ponovno.';
    } finally {
      saljeSe = false;
      zavrsiPrijelaz();
    }
  }
</script>

<svelte:head>
  <title>Potvrdi email | Kaladont</title>
</svelte:head>

<main class="potvrda-emaila">
  {#if pending && tekStigao}
    <p class="nadnaslov">Registracija je započeta</p>
  {:else}
    <p class="nadnaslov">Još jedan korak</p>
  {/if}
  <h1>Potvrdi email adresu</h1>

  {#if slanjeOdbijeno}
    <p class="auth-greska" role="status">
      Potvrda nije poslana. Možeš je odmah ponovno zatražiti kad završi učitavanje
      stranice.
    </p>
  {:else if slanjeNepotvrdeno}
    <p class="auth-greska" role="status">
      Slanje potvrde nije potvrđeno. Provjeri inbox; ako poruka ne stigne, ponovno ju
      zatraži nakon isteka ograničenja.
    </p>
  {/if}

  {#if ucitavanje}
    <p>Provjeravam stanje registracije…</p>
  {:else if pending || profil}
    <p>
      {slanjeOdbijeno || slanjeNepotvrdeno
        ? 'Poveznicu za potvrdu trebali biste pronaći na:'
        : 'Poslali smo poveznicu za potvrdu na:'}
    </p>
    <strong class="email">{emailZaPotvrdu || 'unesenu email adresu'}</strong>
    <p>
      Provjeri primljenu poštu i mapu Neželjena pošta. Za potvrdu koristi isti preglednik
      u kojem si započeo/la ovaj postupak.
    </p>
    <div class="akcije">
      <button
        type="button"
        onclick={() => void ponovnoPosalji()}
        disabled={saljeSe || !smijePonovnoPoslati}
      >
        {#if cooldownSekundi > 0}
          Ponovno pošalji za {cooldownSekundi} s
        {:else if saljeSe}
          Šaljem…
        {:else}
          Ponovno pošalji potvrdu
        {/if}
      </button>
      {#if pending && !pending.smijeResendati
        && pending.resendCooldownMs === 0}
        <p class="greska" role="status">
          Dosegnuta je granica ponovnih slanja. Pokreni registraciju ponovno nakon
          isteka trenutnog postupka.
        </p>
      {/if}
      {#if pending}
        <a href="/registracija?ponovi=1">Promijeni email ili započni ponovno</a>
      {:else}
        <a href="/postavke">Promijeni email adresu</a>
      {/if}
      <button
        type="button"
        class="sporedno"
        onclick={() => void igrajKaoGost()}
        disabled={saljeSe}
      >
        {pending ? 'Nastavi kao gost' : 'Igraj kao gost'}
      </button>
    </div>
  {:else if greska}
    <p class="greska" role="alert">{greska}</p>
    <button type="button" onclick={() => void ucitajStanje()}>Pokušaj ponovno</button>
    <a href="/registracija?ponovi=1">Pokreni registraciju ponovno</a>
  {/if}

  {#if poruka}<p class="obavijest" role="status">{poruka}</p>{/if}
  {#if greska && (pending || profil)}
    <p class="greska" role="alert">{greska}</p>
  {/if}
</main>

<style>
  .potvrda-emaila { width: min(560px, 100%); margin: 0 auto; padding: 56px 0; text-align: center; }
  .nadnaslov { margin: 0 0 8px; color: var(--boja-akcent); font-weight: 800; text-transform: uppercase; }
  h1 { margin: 0 0 20px; font-family: var(--font-naslov); font-size: var(--naslov-1); line-height: 1.05; }
  .potvrda-emaila > p { color: var(--boja-tekst-sekundarni); line-height: 1.6; }
  .email { display: block; margin: 8px 0 20px; overflow-wrap: anywhere; font-size: var(--tekst-veliki); }
  .akcije { display: grid; gap: 12px; margin-top: 28px; }
  button, a { padding: 12px 16px; border: 1px solid var(--boja-cta-pozadina); border-radius: var(--radijus-kartica); background: var(--boja-cta-pozadina); color: var(--boja-cta-tekst); font: inherit; font-weight: 700; text-decoration: none; cursor: pointer; }
  button:disabled { opacity: 0.55; cursor: default; }
  .sporedno, a { background: transparent; color: var(--boja-tekst-osnovni); }
  .obavijest { color: var(--boja-isticanje-tekst) !important; font-weight: 700; }
  .greska { color: var(--boja-poraz-tekst) !important; font-weight: 700; }
</style>
