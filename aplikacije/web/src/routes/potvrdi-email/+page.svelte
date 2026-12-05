<script lang="ts">
  import { goto } from '$app/navigation';
  import { onDestroy, onMount } from 'svelte';
  import { page } from '$app/stores';
  import { ApiGreska, api } from '$lib/api.js';
  import {
    dohvatiStatusRegistracije,
    ponovnoPosaljiPotvrduRegistracije,
    type StatusRegistracijeNaCekanju,
  } from '$lib/auth-klijent.js';
  import {
    dohvatiAuthToken,
    imaRegistriraniSesijskiToken,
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

  const tekStigao = $derived($page.url.searchParams.get('dobrodosao') === '1');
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
    ucitavanje = true;
    greska = null;
    poruka = null;
    try {
      if (imaRegistriraniSesijskiToken()) {
        pending = null;
        const ucitaniProfil = await api<Profil>('/profil');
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
      const ucitaniProfil = await api<Profil>('/profil');
      if (ucitaniProfil.vrsta === 'gost') {
        void goto('/registracija', { replaceState: true });
        return;
      }
      profil = ucitaniProfil;
      if (profil.emailPotvrdjen && !profil.emailNaCekanju) {
        void goto('/', { replaceState: true });
      }
    } catch (razlog) {
      greska = razlog instanceof Error
        ? razlog.message
        : 'Stanje potvrde emaila nije dostupno.';
    } finally {
      ucitavanje = false;
    }
  }

  onMount(() => {
    void ucitajStanje();
    cooldownTimer = setInterval(() => {
      if (cooldownMs > 0) cooldownMs = Math.max(0, cooldownMs - 1_000);
    }, 1_000);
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
    saljeSe = true;
    poruka = null;
    greska = null;
    try {
      if (pending) {
        const odgovor = await ponovnoPosaljiPotvrduRegistracije();
        cooldownMs = odgovor.resendCooldownMs;
        pending = {
          ...pending,
          smijeResendati: false,
          resendCooldownMs: odgovor.resendCooldownMs,
        };
        poruka = 'Nova potvrda je poslana.';
      } else {
        const odgovor = await api<{ poruka: string }>(
          '/racuni/ponovno-poslati-potvrdu',
          { method: 'POST' },
        );
        poruka = odgovor.poruka;
      }
    } catch (razlog) {
      const preostalo = preostaloMsIzGreske(razlog);
      if (preostalo !== null) cooldownMs = preostalo;
      greska = razlog instanceof Error
        ? razlog.message
        : 'Ponovno slanje nije uspjelo.';
    } finally {
      saljeSe = false;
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

  {#if ucitavanje}
    <p>Provjeravam stanje registracije…</p>
  {:else if pending || profil}
    <p>Poslali smo poveznicu za potvrdu na:</p>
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
