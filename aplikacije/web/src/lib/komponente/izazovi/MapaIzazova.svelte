<script lang="ts">
  import type {
    FormatIzazova,
    StavkaKatalogaIzazovaDto,
  } from 'zajednicko';
  import {
    ariaTekstNapretkaFormata,
    postotakNapretka,
    trebaPocniOvdje,
  } from '$lib/izazov-mapa.js';
  import CvorIzazova from './CvorIzazova.svelte';

  const IKONA_FORMATA: Record<FormatIzazova, string> = {
    DV: '/ikone/izazovi-dvoboj-ljudski-igrac-i-jedan-bot.webp',
    TR: '/ikone/izazovi-troboj-ljudski-igrac-i-dva-bota.webp',
    CE: '/ikone/izazovi-cetveroboj-ljudski-igrac-i-tri-bota.webp',
  };

  let {
    sekcije,
    zavrsenoUkupno,
    startOnemogucen = false,
    onOtvori,
  }: {
    sekcije: {
      format: FormatIzazova;
      naziv: string;
      zavrseno: number;
      kartice: StavkaKatalogaIzazovaDto[];
    }[];
    zavrsenoUkupno: number;
    startOnemogucen?: boolean;
    onOtvori: (kartica: StavkaKatalogaIzazovaDto) => void;
  } = $props();
</script>

<div class="mapa" data-testid="izazov-mapa">
  {#each sekcije as sekcija (sekcija.format)}
    <section
      class="format-staza"
      aria-labelledby={`format-${sekcija.format}`}
      data-testid={`izazov-format-${sekcija.format}`}
    >
      <div class="format-glava">
        <h3 id={`format-${sekcija.format}`}>
          <img src={IKONA_FORMATA[sekcija.format]} alt="" width="40" height="40" />
          {sekcija.naziv}
          <span class="format-meta">{sekcija.zavrseno}/5</span>
        </h3>
        <div
          class="format-traka"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={5}
          aria-valuenow={sekcija.zavrseno}
          aria-valuetext={ariaTekstNapretkaFormata(sekcija.naziv, sekcija.zavrseno, 5)}
          aria-label={ariaTekstNapretkaFormata(sekcija.naziv, sekcija.zavrseno, 5)}
        >
          <span style={`width: ${postotakNapretka(sekcija.zavrseno, 5)}%`}></span>
        </div>
      </div>
      <div class="staza">
        {#each sekcija.kartice as kartica (kartica.id)}
          <CvorIzazova
            {kartica}
            pocniOvdje={trebaPocniOvdje(zavrsenoUkupno, kartica.id)}
            {startOnemogucen}
            {onOtvori}
          />
        {/each}
      </div>
    </section>
  {/each}
</div>

<style>
  .mapa {
    display: grid;
    gap: 20px;
    margin-top: 20px;
  }
  @media (min-width: 720px) {
    .mapa {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      align-items: start;
    }
  }
  .format-staza { min-width: 0; }
  .format-glava { margin-bottom: 10px; }
  h3 {
    margin: 0 0 8px;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--tekst-baza);
  }
  h3 img { width: 40px; height: 40px; object-fit: contain; }
  .format-meta {
    color: var(--boja-tekst-sekundarni);
    font-weight: 700;
    font-size: var(--tekst-mali);
  }
  .format-traka {
    height: 8px;
    border-radius: 999px;
    background: var(--boja-povrsina-3);
    overflow: hidden;
  }
  .format-traka span {
    display: block;
    height: 100%;
    background: var(--boja-zuta-krema);
  }
  .staza {
    display: flex;
    flex-direction: column;
    gap: 10px;
    position: relative;
    padding: 4px 0 4px 10px;
  }
  .staza::before {
    content: '';
    position: absolute;
    left: 18px;
    top: 8px;
    bottom: 8px;
    width: 2px;
    background: var(--boja-obrub);
  }
</style>
