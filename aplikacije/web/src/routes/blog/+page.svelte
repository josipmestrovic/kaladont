<script lang="ts">
  import SeoGlava from '$lib/komponente/SeoGlava.svelte';
  import { blogPopisJsonLd } from '$lib/seo.js';

  let { data } = $props();

  const opis = 'Edukativni tekstovi o Kaladontu i disleksiji.';
</script>

<SeoGlava
  title="Blog | Kaladont"
  description={opis}
  putanja="/blog"
  jsonLd={blogPopisJsonLd(data.objave)}
/>

<main class="blog">
  <header class="zaglavlje">
    <p class="nadnaslov">Tekstovi</p>
    <h1>Blog</h1>
    <p>{opis}</p>
  </header>

  {#if data.objave.length === 0}
    <p class="prazno">Objave stižu.</p>
  {:else}
    <div class="popis">
      {#each data.objave as objava (objava.slug)}
        <article class="objava">
          <time datetime={objava.date}>{objava.datumHr}</time>
          <h2><a href="/blog/{objava.slug}">{objava.title}</a></h2>
          <p>{objava.description}</p>
        </article>
      {/each}
    </div>
    {#if data.imaPrije || data.imaDalje}
      <nav class="stranice" aria-label="Stranice bloga">
        {#if data.imaPrije}
          <a href={data.trenutna === 2 ? '/blog' : `/blog?stranica=${data.trenutna - 1}`}>Novije objave</a>
        {/if}
        {#if data.imaDalje}
          <a href="/blog?stranica={data.trenutna + 1}">Starije objave</a>
        {/if}
      </nav>
    {/if}
  {/if}
</main>

<style>
  .blog {
    width: min(780px, 100%);
    margin: 0 auto;
    padding: 36px 0 64px;
  }

  .zaglavlje {
    margin-bottom: 28px;
  }

  .zaglavlje h1 {
    margin: 0;
    font-family: var(--font-naslov);
    color: var(--boja-tekst-naslov);
  }

  .zaglavlje > p:last-child,
  .prazno {
    margin: 8px 0 0;
    color: var(--boja-tekst-sekundarni);
  }

  .nadnaslov {
    margin: 0 0 4px;
    color: var(--boja-akcent);
    font-size: var(--tekst-sitni);
    font-weight: 800;
    text-transform: uppercase;
  }

  .popis {
    padding-top: 24px;
    border-top: 1px solid #d8cfb8;
  }

  .objava {
    padding: 18px 0;
  }

  .objava + .objava {
    border-top: 1px solid #e5ddc8;
  }

  time {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }

  h2 {
    margin: 4px 0 8px;
    font-family: var(--font-naslov);
    font-size: 21px;
  }

  .objava p {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    line-height: 1.55;
  }

  a {
    color: var(--boja-pozadina-primarna);
    font-weight: 700;
  }

  .stranice {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    margin-top: 8px;
    padding-top: 16px;
    border-top: 1px solid #e5ddc8;
  }

  @media (max-width: 999px) {
    .blog {
      padding: 28px 0 48px;
    }
  }
</style>
