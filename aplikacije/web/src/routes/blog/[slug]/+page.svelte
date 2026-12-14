<script lang="ts">
  import type { InlineDio } from '$lib/blog/markdown.js';
  import SeoGlava from '$lib/komponente/SeoGlava.svelte';
  import { blogObjavaJsonLd } from '$lib/seo.js';

  let { data } = $props();
</script>

<SeoGlava
  title="{data.objava.title} | Kaladont"
  description={data.objava.description}
  putanja="/blog/{data.objava.slug}"
  ogType="article"
  jsonLd={blogObjavaJsonLd(data.objava)}
/>

<main class="objava">
  <header class="zaglavlje">
    <p class="nadnaslov"><a href="/blog">Blog</a></p>
    <h1>{data.objava.title}</h1>
    <time datetime={data.objava.date}>{data.objava.datumHr}</time>
  </header>

  <div class="tijelo">
    {#each data.objava.blokovi as blok, indeks (indeks)}
      {#if blok.vrsta === 'h2'}
        <h2>{@render inline(blok.dijelovi)}</h2>
      {:else if blok.vrsta === 'h3'}
        <h3>{@render inline(blok.dijelovi)}</h3>
      {:else if blok.vrsta === 'ul'}
        <ul>
          {#each blok.stavke as stavka, stavkaIndeks (stavkaIndeks)}
            <li>{@render inline(stavka)}</li>
          {/each}
        </ul>
      {:else if blok.vrsta === 'ol'}
        <ol>
          {#each blok.stavke as stavka, stavkaIndeks (stavkaIndeks)}
            <li>{@render inline(stavka)}</li>
          {/each}
        </ol>
      {:else if blok.vrsta === 'p'}
        <p>{@render inline(blok.dijelovi)}</p>
      {/if}
    {/each}
  </div>

  {#snippet inline(dijelovi: InlineDio[])}
    {#each dijelovi as dio, dioIndeks (dioIndeks)}
      {#if dio.vrsta === 'jako'}
        <strong>{dio.tekst}</strong>
      {:else if dio.vrsta === 'kursiv'}
        <em>{dio.tekst}</em>
      {:else if dio.vrsta === 'poveznica'}
        <a href={dio.href}>{dio.tekst}</a>
      {:else}
        {dio.tekst}
      {/if}
    {/each}
  {/snippet}

  <p class="igra"><a href="/">Igraj Kaladont</a></p>

  {#if data.slicne.length > 0}
    <section class="slicne" aria-labelledby="slicne-naslov">
      <h2 id="slicne-naslov">Pročitaj još</h2>
      <ul>
        {#each data.slicne as slicna (slicna.slug)}
          <li><a href="/blog/{slicna.slug}">{slicna.title}</a></li>
        {/each}
      </ul>
    </section>
  {/if}
</main>

<style>
  .objava {
    width: min(780px, 100%);
    margin: 0 auto;
    padding: 36px 0 64px;
  }

  .zaglavlje h1 {
    margin: 0;
    font-family: var(--font-naslov);
    color: var(--boja-tekst-naslov);
  }

  time {
    display: block;
    margin-top: 8px;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }

  .nadnaslov {
    margin: 0 0 4px;
    font-size: var(--tekst-sitni);
    font-weight: 800;
    text-transform: uppercase;
  }

  .tijelo {
    margin-top: 24px;
    padding-top: 24px;
    border-top: 1px solid #d8cfb8;
  }

  .tijelo p,
  .tijelo li {
    line-height: 1.55;
    color: var(--boja-tekst-osnovni);
  }

  .tijelo p {
    margin: 0 0 12px;
  }

  .tijelo h2,
  .tijelo h3 {
    margin: 20px 0 8px;
    font-family: var(--font-naslov);
    color: var(--boja-tekst-naslov);
  }

  .tijelo h2 {
    font-size: 21px;
  }

  .tijelo h3 {
    font-size: 18px;
  }

  .tijelo ul,
  .tijelo ol {
    margin: 0 0 12px;
    padding-left: 1.25em;
  }

  a {
    color: var(--boja-pozadina-primarna);
    font-weight: 700;
  }

  .igra {
    margin: 24px 0 0;
  }

  .slicne {
    margin-top: 28px;
    padding-top: 20px;
    border-top: 1px solid #e5ddc8;
  }

  .slicne h2 {
    margin: 0 0 10px;
    font-family: var(--font-naslov);
    font-size: 21px;
    color: var(--boja-tekst-naslov);
  }

  .slicne ul {
    margin: 0;
    padding-left: 1.25em;
  }

  .slicne li + li {
    margin-top: 6px;
  }

  @media (max-width: 999px) {
    .objava {
      padding: 28px 0 48px;
    }
  }
</style>
