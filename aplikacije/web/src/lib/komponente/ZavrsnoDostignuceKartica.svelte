<script lang="ts">
  import { dohvatiDefinicijuDostignuca } from 'zajednicko';
  import OstvarenostGlobalno from '$lib/komponente/OstvarenostGlobalno.svelte';
  import { ikonaDostignuca } from '$lib/ikone-dostignuca.js';

  let {
    id,
    novaRazina,
    maksimalnaRazina,
    ostvarenost = null,
  }: {
    id: string;
    novaRazina: number;
    maksimalnaRazina: number;
    ostvarenost?: number | null;
  } = $props();

  const definicija = $derived(dohvatiDefinicijuDostignuca(id));
  const naziv = $derived(definicija?.naziv ?? id);
  const opis = $derived(definicija?.opis ?? 'Novo dostignuće.');
  const pragovi = $derived(definicija?.pragovi ?? Array.from({ length: maksimalnaRazina }, (_, i) => i + 1));
</script>

<article class="zavrsno-dostignuce" aria-label={`${naziv}: novo otključano dostignuće`}>
  <span class="zavrsno-dostignuce-ikona" aria-hidden="true">
    <img src={ikonaDostignuca(id)} alt="" />
  </span>
  <div class="zavrsno-dostignuce-sadrzaj">
    <div class="zavrsno-dostignuce-zaglavlje">
      <strong>{naziv}</strong>
      <span class="zavrsno-dostignuce-status">Otključano</span>
    </div>
    <div class="zvjezdice" aria-label={`${novaRazina} od ${maksimalnaRazina} razina`}>
      {#each pragovi as prag, indeks (prag)}
        <img
          src={indeks < novaRazina ? '/ikone/27-zvjezdica-puna.webp' : '/ikone/26-zvjezdica-prazna.webp'}
          alt=""
          aria-hidden="true"
        />
      {/each}
    </div>
    <p>{opis}</p>
    <OstvarenostGlobalno postotak={ostvarenost} />
    <small>Nova razina {novaRazina} / {maksimalnaRazina}</small>
  </div>
</article>

<style>
  .zavrsno-dostignuce {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 14px 16px;
    border: 1.5px solid var(--boja-zlato-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-zlato-pozadina);
    box-shadow: var(--sjena-suptilna);
    animation: zavrsno-dostignuce-ulaz 420ms ease-out;
  }
  .zavrsno-dostignuce-sadrzaj {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 4px;
  }
  .zavrsno-dostignuce-zaglavlje {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .zavrsno-dostignuce-ikona {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    flex: 0 0 48px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--boja-zlato-obrub) 18%, transparent);
  }
  .zavrsno-dostignuce-ikona img { width: 34px; height: 34px; object-fit: contain; }
  .zavrsno-dostignuce-status {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 4px 8px;
    border: 1px solid var(--boja-zlato-obrub);
    border-radius: var(--radijus-kontrola);
    background: transparent;
    color: var(--boja-zlato-tekst);
    font-size: 0.7rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .zvjezdice { display: flex; gap: 3px; }
  .zvjezdice img { width: 1.05rem; height: 1.05rem; object-fit: contain; }
  .zavrsno-dostignuce strong { color: var(--boja-tekst-naslov); }
  .zavrsno-dostignuce p {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }
  .zavrsno-dostignuce small {
    color: var(--boja-zlato-tekst);
    font-weight: 700;
  }

  @keyframes zavrsno-dostignuce-ulaz {
    from { transform: translateY(6px); opacity: 0.4; }
    to { transform: none; opacity: 1; }
  }

  @media (prefers-reduced-motion: reduce) {
    .zavrsno-dostignuce { animation: none; }
  }
</style>
