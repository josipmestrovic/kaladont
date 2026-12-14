<script lang="ts">
  import StatistikaRjecnika from '$lib/komponente/StatistikaRjecnika.svelte';
  import SeoGlava from '$lib/komponente/SeoGlava.svelte';
</script>

<SeoGlava
  title="O igri | Kaladont"
  description="Pregled Kaladonta — hrvatske online igre riječi: formati, pravilnici, rang i licence."
  putanja="/o-igri"
/>

<main class="o-igri">
  <header class="zaglavlje">
    <h1>O igri</h1>
    <p>Natječi se s drugima, penji se rangovima i ljestvicama, skupljaj riječi u kolekciju i otključavaj dostignuća!
    I paralelno razvijaš svoje vještine jezika i širiš vokabular.</p>
    <!-- HINT PR15: novosti žive na /novosti, ne ovdje. -->
    <p class="poveznica-novosti"><a href="/novosti">Najnovije objave →</a></p>
  </header>

  <article class="pregled">
    <section>
      <h2>Što je Kaladont?</h2>
      <p>
        Nekad pasta za zube. Danas igra: reci riječ na zadnja dva slova prethodne.
        Riječ <strong>kaladont</strong> (prihvaćamo i kalodont) završava na <strong>nt</strong>, a nijedna hrvatska riječ
        ne počinje tim slovima.
      </p>
    </section>
  </article>

  <article class="licence">
    <h2>Rječnik</h2>
    <p>
      Popis riječi izveden je iz leksikona <strong>hrLex 1.3</strong> (Nikola Ljubešić, 2019., CLARIN.SI,
      <a href="http://hdl.handle.net/11356/1232">hdl.handle.net/11356/1232</a>), dostupnog pod licencom
      <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.hr">CC BY-SA 4.0</a>. Popis je za potrebe
      igre filtriran (bez vlastitih imena i kratica) te obogaćen podacima za tijek igre (parovi slova,
      leksemske grupe); izvedeni popis dostupan je pod istom licencom na zahtjev.
    </p>

    <StatistikaRjecnika prikaz="tablica" />

    <h2>Avatari</h2>
    <p>
      Avatar sustav koristi <strong>Avatar Illustration System</strong> autora Micaha Laniera pod licencom
      <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
      <a href="https://www.figma.com/community/file/829741575478342595/avatar-illustration-system"
        >Izvorni sustav avatara</a
      >
      prilagođen je za lokalno sastavljanje dijelova i promjenu boja. Dodatni dijelovi nacrtani za Kaladont
      vlastiti su rad.
    </p>

    <h2>Autorska prava i ikone</h2>
    <p>
      © 2026 Kaladont. Autori projekta. Izvorni kod i vlastite ilustracije objavljeni su pod MIT
      licencom. Ta licenca ne mijenja gore navedene licence rječnika i tuđih dijelova avatara.
    </p>
    <p>
      PNG ikone nacrtane su za Kaladont. Kontrolne ikone biblioteke
      <a href="https://lucide.dev/license">Lucide</a> koriste se pod licencom ISC, a dijelovi izvedeni iz
      Feathera pod licencom MIT. <a href="/licence/lucide.txt">Licencne obavijesti i autori</a>.
    </p>

    <h2>Kontakt</h2>
    <p>
      Pitanja, prijedlozi ili prijave grešaka: koristi gumb „Prijavi” u igri, ili nam piši na
      <a href="mailto:info@kaladont.hr">info@kaladont.hr</a>. Više u
      <a href="/uvjeti">Uvjetima korištenja</a> i <a href="/privatnost">Pravilima privatnosti</a>.
    </p>
  </article>
</main>

<style>
  .o-igri {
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

  .zaglavlje > p {
    margin: 8px 0 0;
    color: var(--boja-tekst-sekundarni);
  }

  .poveznica-novosti {
    margin-top: 12px;
  }

  .pregled {
    padding-top: 24px;
    border-top: 1px solid #d8cfb8;
  }

  .pregled section {
    padding: 18px 0;
    border-top: 1px solid #e5ddc8;
  }

  .pregled section:first-child {
    border-top: none;
    padding-top: 0;
  }

  h2 {
    margin: 0 0 10px;
    font-family: var(--font-naslov);
    color: var(--boja-tekst-naslov);
    font-size: 21px;
  }

  p {
    margin: 0 0 12px;
    line-height: 1.55;
  }

  a {
    color: var(--boja-pozadina-primarna);
    font-weight: 700;
  }

  .licence {
    margin-top: 36px;
    padding-top: 28px;
    border-top: 1px solid #d8cfb8;
  }

  .licence h2 {
    margin-top: 24px;
  }

  .licence h2:first-child {
    margin-top: 0;
  }

  @media (max-width: 999px) {
    .o-igri {
      padding: 28px 0 48px;
    }
  }
</style>
