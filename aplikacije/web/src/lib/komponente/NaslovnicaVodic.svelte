<script lang="ts">
  import { putanjaLjestvice } from 'zajednicko';
  import type { BlogKartica } from '$lib/blog/ucitaj.js';
  import NaslovnicaIstaknute from '$lib/komponente/NaslovnicaIstaknute.svelte';
  import { MAKSIMALNO_ZVJEZDICA_NASLOVNICA } from '$lib/naslovnica-dostignuca.js';
  import { FAQ_PITANJA } from '$lib/seo.js';

  let { istaknute = [] }: { istaknute?: BlogKartica[] } = $props();

  const mjesecniProsjek = putanjaLjestvice('prosjek_bodova', 'mjesecno');
  const mjesecniNiz = putanjaLjestvice('niz_pobjeda', 'mjesecno');
  const mjesecniBrzi = putanjaLjestvice('najbrzi_igraci', 'mjesecno');
  const mjesecniRijeci = putanjaLjestvice('niz_rijeci', 'mjesecno');
  const ukupnoIskustvo = putanjaLjestvice('iskustvo');
  const ukupnoKolekcija = putanjaLjestvice('kolekcija');
  const ukupnoIzazovi = putanjaLjestvice('izazovi');
  const ukupnoDostignuca = putanjaLjestvice('dostignuca');
</script>

<div class="vodic">
  <section aria-labelledby="vodic-pravila">
    <h2 id="vodic-pravila">Pravila</h2>
    <p>
      Cilj je nastaviti riječ na zadnja 2 slova prethodne riječi. Ispada onaj tko ne zna nastavak.
      <a href="/pravila-kaladonta">Pročitaj više o pravilima</a>.
    </p>
  </section>

  <section aria-labelledby="vodic-nacini">
    <h2 id="vodic-nacini">Načini igranja</h2>
    <p>Postoje ovi modovi:</p>
    <ul>
      <li>Brza igra u dvoje ili troje s drugim igračima. Ako nema igrača, igra spoji botove.</li>
      <li>Izazovi, kampanja protiv botova u kojoj prelaziš razine.</li>
      <li>Trening, mjesto gdje biraš broj i težinu protivnika botova i vježbaš.</li>
      <li>Privatna soba, gdje preko linka skupiš svoju ekipu i igrate po svojim pravilima.</li>
    </ul>

    <h3>Brza igra</h3>
    <p>
      Multiplayer način koji utječe na rang i ljestvice. Zamišljen je kao natjecateljski mod. Igrači se natječu na ovim ljestvicama:
    </p>
    <ul>
      <li><a href={mjesecniProsjek}>Prosjek bodova</a></li>
      <li><a href={mjesecniNiz}>Niz pobjeda</a></li>
      <li><a href={mjesecniBrzi}>Najbrži igrači</a></li>
      <li><a href={mjesecniRijeci}>Niz riječi</a></li>
    </ul>

    <h3>Izazovi</h3>
    <p>
      Otključava dostignuća, iskustvo, kolekciju i ostali napredak, ali ne utječe na rang. Igra se isključivo protiv botova.
    </p>
    <p>
      Postoje 4 razine koje treba preći, a svaka u sebi ima podrazine koje treba otključati da bi se išlo na sljedeću.
    </p>
    <p>
      Svaki dan postoji <strong>Izazov dana</strong>. Registrirani račun za prvi uspjeh dobiva 200 XP; gost vidi kvačicu bez XP-a.
    </p>
    <p>Postoje i posebni uvjeti igranja, na primjer:</p>
    <ul>
      <li>skraćeno ti je vrijeme za potez</li>
      <li>uz pobjedu moraš odigrati određeni broj dugih riječi</li>
      <li>ne smiješ pogriješiti unos jer odmah gubiš</li>
    </ul>

    <h3>Trening</h3>
    <p>
      U treningu <strong>nema tajmera</strong>. Opušteno možeš isprobati igru i različite težine. Biraš težinu i broj protivnika. Trenutno imamo:
    </p>
    <ul>
      <li>
        <strong>Početnik</strong> te nikad neće izbaciti, osim ako mu ne ostaviš „ka”. Često ostavlja nastavke na koje ti njega možeš izbaciti.
      </li>
      <li>
        <strong>Iskusni</strong> gleda kako da te izbaci ako je moguće, ali neće baš svaki put. Nekad namjerno igra riječi koje ti ne daju priliku da ti njega izbaciš.
      </li>
      <li>
        <strong>Majstor</strong> izbacuje skoro pa uvijek i često pazi da ne da nastavak koji ti omogućuje da ga izbaciš.
      </li>
      <li>
        <strong>Velemajstor</strong> te izbacuje ako može, a jako su male šanse da ti ostavi riječ na koju ćeš ti njega moći izbaciti.
      </li>
    </ul>

    <h3>Privatna soba</h3>
    <p>Ovdje možeš dovesti do 8 ljudi i igrati zajedno. Dok privatna igra traje, imate i malu ljestvicu.</p>
    <p>Možete mijenjati pravila, kako se boduje, koje vrste riječi i slično.</p>
    <p>Privatna igra ima dodatna pravila:</p>
    <ul>
      <li>
        <strong>KA-ZNA</strong> — ispada onaj koji ne zna nastavak, osim u slučaju kaladonta, kada ispada onaj tko ga je omogućio.
      </li>
      <li>
        <strong>Dokaži nastavak</strong> — ako protivnik ne zna nastavak na tvoju riječ, moraš ti dokazati nastavak, inače ispadaš umjesto njega.
      </li>
    </ul>
  </section>

  <section aria-labelledby="vodic-ljestvice">
    <h2 id="vodic-ljestvice">Ljestvice</h2>
    <p>Imamo ljestvice za:</p>
    <ul>
      <li><a href={mjesecniProsjek}>Brza igra</a></li>
      <li><a href={ukupnoIskustvo}>Ukupni napredak</a></li>
      <li><a href="/ljestvice?kategorija=najopasnije">Najopasnije riječi</a></li>
    </ul>

    <h3>Brza igra</h3>
    <p>Brza igra ima 4 ljestvice:</p>
    <ul>
      <li><a href={mjesecniProsjek}>Prosjek bodova</a></li>
      <li><a href={mjesecniNiz}>Niz pobjeda</a></li>
      <li><a href={mjesecniBrzi}>Najbrži igrači</a></li>
      <li><a href={mjesecniRijeci}>Niz riječi</a></li>
    </ul>
    <p>Svaka od njih ima mjesečnu ljestvicu i ljestvicu svih vremena, odvojeno za Dvoboj i Troboj.</p>

    <h3>Ukupni napredak</h3>
    <p>Na ukupnom napretku su:</p>
    <ul>
      <li><a href={ukupnoIskustvo}>Iskustvo (XP)</a></li>
      <li><a href={ukupnoKolekcija}>Kolekcionari</a></li>
      <li><a href={ukupnoIzazovi}>Izazivači</a></li>
      <li><a href={ukupnoDostignuca}>Dostignuća</a></li>
    </ul>

    <h3>Najopasnije riječi</h3>
    <p>
      Ovdje možeš otkriti riječi na kojima igrači najčešće ispadaju i iskoristiti ih u sljedećoj igri.
      <a href="/ljestvice?kategorija=najopasnije">Vidi najopasnije riječi</a>.
    </p>
  </section>

  <section aria-labelledby="vodic-misije">
    <h2 id="vodic-misije">Misije</h2>
    <p>Misije su dnevni i tjedni zadaci. Gost ih vidi i napreduje na ovom uređaju; nakon registracije se napredak prenosi i XP se dodjeljuje. Dovršena dnevna donosi 200 XP, tjedna 2.000 XP.</p>
    <p>
      Svake ponoći po našem vremenu dobiješ jednu novu dnevnu misiju, dok imaš slobodno mjesto. Najviše ih možeš imati tri. Nedovršena dnevna ne istječe i čuva napredak. Nova ne stiže čim jednu završiš, nego sljedeći dan.
    </p>
    <p>U ponedjeljak u ponoć dobiješ tri nove tjedne. Nedovršene tjedne tada istječu i kreću od nule.</p>
  </section>

  <section aria-labelledby="vodic-kolekcija">
    <h2 id="vodic-kolekcija">Kolekcija</h2>
    <p>
      Kolekcija pamti osnovne riječi koje si sam prihvatio. „Dobar”, „dobra” i „dobro” su jedna riječ, a isto vrijedi za stupnjeve pridjeva i priloga. Istu riječ drugi put ne dobiješ ponovo.
    </p>
    <p>Broji se u Brzoj igri, privatnoj sobi, treningu i izazovima.</p>
    <p>
      Broj različitih riječi diže razinu: Početnik, Prvi koraci (10), Sakupljač (25), Tragač (50), Poznavatelj (100), Lovac na riječi (250), Kolekcionar (500), Veliki kolekcionar (1.000), Majstor riječi (2.500), Legenda rječnika (10.000).
    </p>
    <p>
      U zbirci su razvrstane po vrsti, na primjer imenice ili glagoli. Postoje i posebne oznake u kolekciji za duge ili rijetke riječi.
    </p>
  </section>

  <section aria-labelledby="vodic-dostignuca">
    <h2 id="vodic-dostignuca">Dostignuća</h2>
    <p>
      Svako dostignuće ima do pet zvjezdica, ukupno ih je {MAKSIMALNO_ZVJEZDICA_NASLOVNICA}.
      <a href="/dostignuca">Pogledaj listu dostignuća</a>.
    </p>
    <p>Raspoređena su u pet skupina: napredak, riječi, vještina, kaladont i igra. Na kartici piše što točno broji.</p>
    <p>
      Javna igra broji gotovo sve. Privatna soba broji rijetke i duge riječi, niz te završene privatne igre. Trening broji pobjede protiv računala i iste riječi. Izazovi imaju vlastito dostignuće, Izazivač.
    </p>
    <p>
      Gost ih čuva na ovom uređaju, a registracijom ostaju uz račun. Nova zvjezdica vidi se na kraju igre i stiže u sandučić. Oznaka „novo” traje 24 sata.
    </p>
  </section>

  <NaslovnicaIstaknute objave={istaknute} />

  <section aria-labelledby="naslovnica-faq-naslov">
    <h2 id="naslovnica-faq-naslov">Pitanja</h2>
    {#each FAQ_PITANJA as stavka (stavka.pitanje)}
      <article>
        <h3>{stavka.pitanje}</h3>
        <p>
          {#each stavka.dijelovi as dio, indeks (`${stavka.pitanje}-${indeks}`)}
            {#if dio.href && dio.vanjski}
              <a href={dio.href} target="_blank" rel="noopener noreferrer">{dio.tekst}</a>
            {:else if dio.href}
              <a href={dio.href}>{dio.tekst}</a>
            {:else}
              {dio.tekst}
            {/if}
          {/each}
        </p>
      </article>
    {/each}
  </section>
</div>

<style>
  .vodic {
    display: grid;
    gap: 28px;
  }

  h2 {
    margin: 0 0 8px;
    font-family: var(--font-naslov);
    font-size: 26px;
    line-height: 1.05;
    color: var(--boja-tekst-naslov);
  }

  h3 {
    margin: 16px 0 6px;
    font-size: 21px;
    line-height: var(--visina-reda-naslov);
    font-weight: 700;
    color: var(--boja-tekst-osnovni);
  }

  p,
  li {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    line-height: 1.55;
  }

  p + p {
    margin-top: 8px;
  }

  ul {
    margin: 8px 0 0;
    padding-left: 1.2rem;
    display: grid;
    gap: 6px;
  }

  a {
    color: var(--boja-pozadina-primarna);
    font-weight: 700;
    text-decoration: underline;
    text-decoration-thickness: from-font;
  }

  article {
    display: grid;
    gap: 4px;
    padding: 10px 0;
    border-bottom: 1px solid var(--boja-obrub);
  }

  article h3 {
    margin: 0;
  }

  @media (min-width: 1000px) {
    h2 {
      font-size: var(--naslov-3);
    }

    h3 {
      font-size: 26px;
    }
  }
</style>
