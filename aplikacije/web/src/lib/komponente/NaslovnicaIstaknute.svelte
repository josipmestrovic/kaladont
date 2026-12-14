<script lang="ts">
  import type { BlogKartica } from '$lib/blog/ucitaj.js';

  let { objave }: { objave: BlogKartica[] } = $props();
</script>

{#if objave.length > 0}
  <section class="istaknute" aria-labelledby="istaknute-naslov" data-testid="naslovnica-istaknute">
    <h2 id="istaknute-naslov">Istaknute objave</h2>
    <ul>
      {#each objave as objava (objava.slug)}
        <li>
          <a class="kartica" href="/blog/{objava.slug}">
            <time datetime={objava.date}>{objava.datumHr}</time>
            <span class="naslov">{objava.title}</span>
            <span class="opis">{objava.description}</span>
          </a>
        </li>
      {/each}
    </ul>
    <a class="sve" href="/blog">Sve objave</a>
  </section>
{/if}

<style>
  .istaknute h2 {
    margin: 0 0 12px;
    font-family: var(--font-naslov);
    font-size: 26px;
    line-height: 1.05;
    color: var(--boja-tekst-naslov);
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 12px;
  }

  .kartica {
    display: grid;
    gap: 6px;
    height: 100%;
    padding: 16px;
    border-radius: var(--radijus-kartica);
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    text-decoration: none;
    font-weight: 400;
  }

  time {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }

  .naslov {
    font-family: var(--font-naslov);
    font-size: 21px;
    line-height: 1.25;
    color: var(--boja-tekst-naslov);
  }

  .opis {
    color: var(--boja-tekst-sekundarni);
    line-height: 1.45;
  }

  .sve {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-top: 16px;
    padding: 10px 22px;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font-family: var(--font-naslov);
    font-size: 18px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-decoration: none;
  }

  @media (min-width: 1000px) {
    .istaknute h2 {
      font-size: var(--naslov-3);
    }

    ul {
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    }

    .naslov {
      min-height: calc(1.25em * 3);
    }

    .opis {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
      line-clamp: 3;
      min-height: calc(1.45em * 3);
    }
  }
</style>
