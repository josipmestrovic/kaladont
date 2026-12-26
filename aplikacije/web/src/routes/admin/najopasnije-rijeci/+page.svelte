<script lang="ts">
  import { onMount } from 'svelte';
  import {
    MAKSIMALNA_DULJINA_OBJASNJENJA_RIJECI,
    type FilterAdminObjasnjenjaRijeci,
    type StavkaAdminObjasnjenjaRijeci,
  } from 'zajednicko';
  import { api, ApiGreska } from '$lib/api.js';
  import { pokaziUspjeh } from '$lib/uspjeh-obavijest.svelte.js';

  let stavke = $state<StavkaAdminObjasnjenjaRijeci[]>([]);
  let filter = $state<FilterAdminObjasnjenjaRijeci>('sve');
  let upit = $state('');
  let greska = $state<string | null>(null);
  let ucitava = $state(false);
  let uredjivanje = $state<Record<string, string>>({});
  let spremanje = $state<string | null>(null);
  let novaRijec = $state('');
  let novoObjasnjenje = $state('');
  let generacijaUcitavanja = 0;

  const FILTERI: { vrijednost: FilterAdminObjasnjenjaRijeci; oznaka: string }[] = [
    { vrijednost: 'sve', oznaka: 'Sve' },
    { vrijednost: 'bez', oznaka: 'Bez objašnjenja' },
    { vrijednost: 'llm_nacrt', oznaka: 'LLM nacrt' },
    { vrijednost: 'admin', oznaka: 'Admin' },
  ];

  function oznakaIzvora(stavka: StavkaAdminObjasnjenjaRijeci): string {
    if (!stavka.imaObjasnjenje) return 'Nema objašnjenja';
    return stavka.izvor === 'admin' ? 'Admin' : 'LLM nacrt';
  }

  async function ucitaj() {
    const generacija = ++generacijaUcitavanja;
    ucitava = true;
    greska = null;
    try {
      const params = new URLSearchParams({ filter });
      if (upit.trim()) params.set('q', upit.trim());
      const odgovor = await api<{ rijeci: StavkaAdminObjasnjenjaRijeci[] }>(
        `/admin/najopasnije-objasnjenja?${params}`,
      );
      if (generacija !== generacijaUcitavanja) return;
      stavke = odgovor.rijeci;
      const sljedeca: Record<string, string> = {};
      for (const stavka of stavke) {
        sljedeca[stavka.rijec] = stavka.objasnjenje ?? '';
      }
      uredjivanje = sljedeca;
    } catch (e) {
      if (generacija !== generacijaUcitavanja) return;
      greska = e instanceof Error ? e.message : 'Popis objašnjenja nije dostupan.';
    } finally {
      if (generacija === generacijaUcitavanja) ucitava = false;
    }
  }

  async function spremi(rijec: string) {
    spremanje = rijec;
    greska = null;
    try {
      await api(`/admin/najopasnije-objasnjenja/${encodeURIComponent(rijec)}`, {
        method: 'PUT',
        body: JSON.stringify({ objasnjenje: uredjivanje[rijec] ?? '' }),
      });
      pokaziUspjeh('Objašnjenje je spremljeno.');
      await ucitaj();
    } catch (e) {
      greska = e instanceof ApiGreska || e instanceof Error ? e.message : 'Spremanje nije uspjelo.';
    } finally {
      spremanje = null;
    }
  }

  async function obrisi(rijec: string) {
    if (!confirm(`Obrisati objašnjenje za „${rijec}”?`)) return;
    spremanje = rijec;
    greska = null;
    try {
      await api(`/admin/najopasnije-objasnjenja/${encodeURIComponent(rijec)}`, { method: 'DELETE' });
      pokaziUspjeh('Objašnjenje je obrisano.');
      await ucitaj();
    } catch (e) {
      greska = e instanceof Error ? e.message : 'Brisanje nije uspjelo.';
    } finally {
      spremanje = null;
    }
  }

  async function dodaj() {
    const rijec = novaRijec.trim();
    if (!rijec) return;
    uredjivanje = { ...uredjivanje, [rijec]: novoObjasnjenje };
    await spremi(rijec);
    if (!greska) {
      novaRijec = '';
      novoObjasnjenje = '';
    }
  }

  onMount(() => {
    void ucitaj();
  });
</script>

<svelte:head>
  <title>Objašnjenja najopasnijih riječi | Admin | Kaladont</title>
</svelte:head>

<h1>Objašnjenja najopasnijih riječi</h1>
<p class="opis">
  Uredi kratka objašnjenja za javni popis. Izmjena je odmah vidljiva na ljestvici, bez restarta poslužitelja.
  Popis uključuje trenutnih top 100 i sva spremljena objašnjenja izvan tog popisa.
</p>

<form
  class="alati"
  onsubmit={(dogadjaj) => {
    dogadjaj.preventDefault();
    void ucitaj();
  }}
>
  <label>
    Filter
    <select bind:value={filter} onchange={() => void ucitaj()}>
      {#each FILTERI as stavka (stavka.vrijednost)}
        <option value={stavka.vrijednost}>{stavka.oznaka}</option>
      {/each}
    </select>
  </label>
  <label>
    Pretraga
    <input type="search" bind:value={upit} placeholder="riječ ili tekst" />
  </label>
  <button type="submit">Traži</button>
</form>

<section class="dodaj" aria-label="Dodaj objašnjenje">
  <h2>Dodaj ili uredi bilo koju riječ</h2>
  <label>
    Riječ
    <input bind:value={novaRijec} maxlength="40" />
  </label>
  <label>
    Objašnjenje
    <textarea bind:value={novoObjasnjenje} maxlength={MAKSIMALNA_DULJINA_OBJASNJENJA_RIJECI} rows="3"></textarea>
  </label>
  <button type="button" onclick={() => void dodaj()} disabled={!novaRijec.trim() || spremanje !== null}>
    Spremi objašnjenje
  </button>
</section>

{#if greska}
  <p role="alert">{greska}</p>
{/if}

{#if ucitava && stavke.length === 0}
  <p>Učitavanje…</p>
{:else}
  <table class="tablica tablica-mobilni-retci">
    <thead>
      <tr>
        <th scope="col">#</th>
        <th scope="col">Riječ</th>
        <th scope="col">Eliminacije</th>
        <th scope="col">Status</th>
        <th scope="col">Objašnjenje</th>
        <th scope="col">Akcije</th>
      </tr>
    </thead>
    <tbody>
      {#each stavke as stavka (stavka.rijec)}
        <tr>
          <td data-label="#">{stavka.mjesto ?? '—'}</td>
          <th scope="row">{stavka.rijec}</th>
          <td data-label="Eliminacije">{stavka.brojEliminacija ?? '—'}</td>
          <td data-label="Status">{oznakaIzvora(stavka)}</td>
          <td data-label="Objašnjenje">
            <textarea
              rows="3"
              maxlength={MAKSIMALNA_DULJINA_OBJASNJENJA_RIJECI}
              value={uredjivanje[stavka.rijec] ?? ''}
              oninput={(dogadjaj) => {
                uredjivanje = {
                  ...uredjivanje,
                  [stavka.rijec]: (dogadjaj.currentTarget as HTMLTextAreaElement).value,
                };
              }}
            ></textarea>
          </td>
          <td data-label="Akcije" class="akcije">
            <button
              type="button"
              onclick={() => void spremi(stavka.rijec)}
              disabled={spremanje !== null}
            >Spremi</button>
            {#if stavka.imaObjasnjenje}
              <button
                type="button"
                onclick={() => void obrisi(stavka.rijec)}
                disabled={spremanje !== null}
              >Obriši</button>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
{/if}

<style>
  .opis {
    color: #555;
    max-width: 52rem;
  }

  .alati,
  .dodaj {
    display: grid;
    gap: 10px;
    margin: 16px 0;
  }

  .alati {
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    align-items: end;
  }

  label {
    display: grid;
    gap: 4px;
    font-weight: 600;
  }

  input,
  select,
  textarea {
    font: inherit;
    padding: 8px;
  }

  .tablica {
    width: 100%;
    border-collapse: collapse;
    margin: 16px 0;
    font-size: var(--tekst-sitni);
  }

  .tablica th,
  .tablica td {
    padding: 10px 8px;
    border-bottom: 1px solid #eee;
    text-align: left;
    vertical-align: top;
  }

  .akcije {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
