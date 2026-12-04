<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { api } from '$lib/api.js';
  import { prijediNaGostujucuSesiju, zapocniAuthPrijelaz } from '$lib/identitet.js';
  import { osvjeziSocketIdentitet } from '$lib/socket.js';

  interface Profil {
    email: string | null;
    emailNaCekanju: string | null;
    emailPotvrdjen: boolean;
  }

  let profil = $state<Profil | null>(null);
  let poruka = $state<string | null>(null);
  let greska = $state<string | null>(null);
  let saljeSe = $state(false);

  const emailZaPotvrdu = $derived(profil?.emailNaCekanju ?? profil?.email ?? '');
  const tekStigao = $derived($page.url.searchParams.get('dobrodosao') === '1');

  onMount(async () => {
    try {
      profil = await api<Profil>('/profil');
      if (profil.emailPotvrdjen) void goto('/');
    } catch {
      void goto('/prijava');
    }
  });

  async function ponovnoPosalji(): Promise<void> {
    saljeSe = true;
    poruka = null;
    greska = null;
    try {
      const odgovor = await api<{ poruka: string }>('/racuni/ponovno-poslati-potvrdu', { method: 'POST' });
      poruka = odgovor.poruka;
    } catch (razlog) {
      greska = razlog instanceof Error ? razlog.message : 'Ponovno slanje nije uspjelo.';
    } finally {
      saljeSe = false;
    }
  }

  async function igrajKaoGost(): Promise<void> {
    saljeSe = true;
    const zavrsiAuthPrijelaz = zapocniAuthPrijelaz();
    try {
      await api('/racuni/odjava', { method: 'POST' }).catch(() => {});
      await prijediNaGostujucuSesiju();
      await osvjeziSocketIdentitet();
      window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
      void goto('/');
    } finally {
      zavrsiAuthPrijelaz();
    }
  }
</script>

<svelte:head>
  <title>Potvrdi email | Kaladont</title>
</svelte:head>

<main class="potvrda-emaila">
  {#if tekStigao}
    <p class="nadnaslov">Registracija je gotova</p>
    <h1>Dobrodošao/la u Kaladont!</h1>
    <p class="cestitka">Tvoj račun je spreman. Ostao je još samo jedan korak.</p>
  {:else}
    <p class="nadnaslov">Još jedan korak</p>
    <h1>Potvrdi email adresu</h1>
  {/if}
  {#if profil}
    <p>Poslali smo poveznicu za potvrdu na:</p>
    <strong class="email">{emailZaPotvrdu}</strong>
    <p>Provjeri primljenu poštu i mapu Neželjena pošta. Dok ne potvrdiš adresu, ne možeš ulaziti u javne ni privatne igre.</p>
    <div class="akcije">
      <button type="button" onclick={() => void ponovnoPosalji()} disabled={saljeSe}>
        {saljeSe ? 'Šaljem...' : 'Ponovno pošalji potvrdu'}
      </button>
      <a href="/postavke">Promijeni email adresu</a>
      <button type="button" class="sporedno" onclick={() => void igrajKaoGost()} disabled={saljeSe}>Igraj kao gost</button>
    </div>
  {:else}
    <p>Učitavanje podataka računa...</p>
  {/if}
  {#if poruka}<p class="obavijest" role="status">{poruka}</p>{/if}
  {#if greska}<p class="greska" role="alert">{greska}</p>{/if}
</main>

<style>
  .potvrda-emaila { width: min(560px, 100%); margin: 0 auto; padding: 56px 0; text-align: center; }
  .nadnaslov { margin: 0 0 8px; color: var(--boja-akcent); font-weight: 800; text-transform: uppercase; }
  h1 { margin: 0 0 20px; font-family: var(--font-naslov); font-size: var(--naslov-1); line-height: 1.05; }
  .potvrda-emaila > p { color: var(--boja-tekst-sekundarni); line-height: 1.6; }
  .cestitka { margin: -8px 0 20px; font-size: var(--tekst-veliki); }
  .email { display: block; margin: 8px 0 20px; overflow-wrap: anywhere; font-size: var(--tekst-veliki); }
  .akcije { display: grid; gap: 12px; margin-top: 28px; }
  button, a { padding: 12px 16px; border: 1px solid var(--boja-cta-pozadina); border-radius: var(--radijus-kartica); background: var(--boja-cta-pozadina); color: var(--boja-cta-tekst); font: inherit; font-weight: 700; text-decoration: none; cursor: pointer; }
  .sporedno, a { background: transparent; color: var(--boja-tekst-osnovni); }
  .obavijest { color: var(--boja-isticanje-tekst) !important; font-weight: 700; }
  .greska { color: var(--boja-poraz-tekst) !important; font-weight: 700; }
</style>
