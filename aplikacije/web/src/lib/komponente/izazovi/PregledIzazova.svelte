<script lang="ts">
  import { tick } from 'svelte';
  import type { StavkaKatalogaIzazovaDto } from 'zajednicko';
  import { NAZIVI_FORMATA_IZAZOVA, PRAG_DUGE_RIJECI_IZAZOVA } from 'zajednicko';
  import { procijenjenoTrajanjeIzazova } from '$lib/izazov-trajanje.js';

  let {
    kartica,
    startOnemogucen = false,
    onZatvori,
    onZapocni,
  }: {
    kartica: StavkaKatalogaIzazovaDto;
    startOnemogucen?: boolean;
    onZatvori: () => void;
    onZapocni: () => void;
  } = $props();

  let dijalog = $state<HTMLDivElement | undefined>(undefined);
  const trajanje = $derived(procijenjenoTrajanjeIzazova(kartica));
  const sekunde = $derived(Math.round(kartica.turnDurationMs / 1000));
  const naslovPregleda = $derived(
    `${kartica.naziv} · ${NAZIVI_FORMATA_IZAZOVA[kartica.format]}`,
  );

  const uvjeti = $derived.by(() => {
    const lista: string[] = [];
    const duge = kartica.ciljevi.dugeRijeci ?? 0;
    if (duge > 0) {
      lista.push(
        duge === 1
          ? `1 riječ od najmanje ${PRAG_DUGE_RIJECI_IZAZOVA} slova`
          : `${duge} riječi od najmanje ${PRAG_DUGE_RIJECI_IZAZOVA} slova`,
      );
    }
    if (kartica.ciljevi.bezPogreske) lista.push('Bez pogreške');
    if (kartica.ciljevi.bezZavrsavanjaNaKa) lista.push('Ne smiješ završiti na KA');
    if (lista.length === 0) lista.push('Pobjedi, bez posebnih uvjeta');
    return lista;
  });

  $effect(() => {
    void tick().then(() => {
      dijalog?.querySelector<HTMLElement>('button.primarni')?.focus();
    });
  });

  function naTipku(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onZatvori();
    }
  }
</script>

<svelte:window onkeydown={naTipku} />

<div class="zastor" role="presentation" onclick={onZatvori}></div>
<div
  class="dijalog"
  bind:this={dijalog}
  role="dialog"
  aria-modal="true"
  aria-labelledby="pregled-izazova-naslov"
  data-testid="izazov-pregled"
>
  <h2 id="pregled-izazova-naslov">{naslovPregleda}</h2>
  <dl>
    <div>
      <dt>Vrijeme po potezu</dt>
      <dd>{sekunde} s</dd>
    </div>
    <div>
      <dt>Posebni uvjeti</dt>
      <dd>
        <ul>
          {#each uvjeti as uvjet (uvjet)}
            <li>{uvjet}</li>
          {/each}
        </ul>
      </dd>
    </div>
    <div>
      <dt>Očekivano trajanje</dt>
      <dd>{trajanje.tekst}</dd>
    </div>
    <div>
      <dt>Nagrada</dt>
      <dd>{kartica.xp} XP</dd>
    </div>
  </dl>
  <div class="akcije">
    <button type="button" class="sporedni" onclick={onZatvori}>Odustani</button>
    <button
      type="button"
      class="primarni"
      data-testid="izazov-pregled-zapocni"
      disabled={startOnemogucen}
      onclick={onZapocni}
    >
      Započni
    </button>
  </div>
</div>

<style>
  .zastor {
    position: fixed;
    inset: 0;
    background: rgb(0 0 0 / 45%);
    z-index: 40;
  }
  .dijalog {
    position: fixed;
    z-index: 41;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: min(92vw, 420px);
    max-height: min(88vh, 640px);
    overflow: auto;
    padding: 20px;
    border: 1px solid var(--boja-obrub);
    border-radius: 16px;
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
  }
  h2 { margin: 0 0 12px; font-size: 1.25rem; }
  dl { margin: 0; display: grid; gap: 10px; }
  dt { font-size: var(--tekst-sitni); color: var(--boja-tekst-sekundarni); font-weight: 700; }
  dd { margin: 2px 0 0; font-weight: 700; }
  ul { margin: 0; padding-left: 1.1rem; }
  .akcije {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 16px;
  }
  button {
    min-height: 44px;
    padding: 8px 14px;
    border-radius: 10px;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  .sporedni {
    border: 1px solid var(--boja-obrub);
    background: transparent;
    color: inherit;
  }
  .primarni {
    border: 0;
    background: var(--boja-pozadina-primarna);
    color: var(--boja-tekst-na-primarnoj, #fff);
  }
  .primarni:disabled { opacity: 0.6; cursor: default; }
</style>
