<script lang="ts">
  import { page } from '$app/state';
  import { tekstGreskeStranice } from '$lib/klijentska-greska.js';

  const tekst = $derived(tekstGreskeStranice(page.status, page.error?.message));
  const href = $derived(`${page.url.pathname}${page.url.search}`);
</script>

<main class="greska-stranica">
  <p class="nadnaslov">{page.status}</p>
  <h1>{tekst.naslov}</h1>
  <p>{tekst.opis}</p>
  <a href={href} data-sveltekit-reload>Osvježi</a>
</main>

<style>
  .greska-stranica {
    width: min(440px, 100%);
    min-height: 70dvh;
    display: flex;
    margin: 0 auto;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 16px;
  }

  .nadnaslov {
    margin: 0;
    color: var(--boja-akcent);
    font-size: var(--tekst-sitni);
    font-weight: 800;
  }

  h1,
  p {
    margin: 0;
  }

  p {
    color: var(--boja-tekst-sekundarni);
    line-height: 1.5;
  }

  a {
    display: inline-block;
    padding: 14px 24px;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font-weight: 700;
    text-decoration: none;
  }
</style>
