<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { ChevronLeft, ChevronRight } from 'lucide-svelte';

  const zanimljivosti = [
    {
      naslov: 'Najstariju gramatiku hrvatskog književnog jezika napisao je isusovac.',
      tekst: 'Bartol Kašić početkom 17. stoljeća napisao je Institutionum linguae illyricae (Ustroj ilirskoga/hrvatskoga jezika): knjiga je objavljena u Rimu 1604. godine.',
    },
    {
      naslov: 'Šest govora na hrvatskom jeziku u Saboru smatra se osobito znamenitima.',
      tekst: 'Riječ je o govorima Ivana Kukuljevića Sakcinskog 1843., koji je dugo važio za najstariji govor na hrvatskom jeziku u Saboru. Zatim Josipa Jurja Strossmayera 1861., Ante Starčevića 1861., Ivana Mažuranića 1886., Stjepana Radića 1918., Franje Tuđmana 30. svibnja 1990.',
    },
    {
      naslov: 'Hrvatski jezik pripada indoeuropskim jezicima.',
      tekst: 'Hrvatski je slavenski jezik, zapadnojužnoslavenske podskupine u slavenskoj grani indoeuropske jezične porodice koji se kao i ostali slavenski jezici razvio iz praslavenskoga.',
    },
    {
      naslov: 'Najstariji su hrvatski tekstovi pisani svojevrsnom mješavinom hrvatske inačice crkvenoslavenskog jezika i arhaične čakavštine te isključivo glagoljicom.',
      tekst: 'Od XII. stoljeća Hrvati razvijaju vlastitu inačicu ćiriličnoga pisma koja se najčešće naziva bosančicom, a od XIV. stoljeća sve se češće počinju koristiti i latiničkim pismom.',
    },
    {
      naslov: 'U doba Hrvatskoga narodnog preporoda u prvoj polovici XIX. st. zapadna novoštokavština postaje temeljem općehrvatskoga jezičnoga standarda.',
      tekst: 'Pod utjecajem sjevernih i zapadnih slavenskih jezika uvodi se morfofonološki pravopis, a u grafiju dijakritički znakovi. Grafija se ustaljuje tek krajem XIX. st. (s pravopisom I. Broza).',
    },
  ];
  let poredak = $state(zanimljivosti);
  let indeks = $state(0);
  let klizac: HTMLDivElement | undefined = $state();
  /** Dok traje programski pomak, sigurnosna mreža ne vraća traku. */
  let ciljPomaka: number | null = null;
  let zadnjiScrollLijevo = -1;
  let cekanjaCilja = 0;
  let tajmerCilja: ReturnType<typeof setTimeout> | null = null;

  onMount(() => {
    const izmjesano = [...zanimljivosti];
    for (let i = izmjesano.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [izmjesano[i], izmjesano[j]] = [izmjesano[j]!, izmjesano[i]!];
    }
    poredak = izmjesano;
  });

  function otkaziTajmerCilja() {
    if (tajmerCilja) clearTimeout(tajmerCilja);
    tajmerCilja = null;
  }

  function zakaziOtpustanjeCilja(cilj: number) {
    otkaziTajmerCilja();
    tajmerCilja = setTimeout(() => {
      tajmerCilja = null;
      if (ciljPomaka !== cilj || !klizac?.clientWidth) return;
      const lijevo = klizac.scrollLeft;
      const ciljLijevo = cilj * klizac.clientWidth;
      if (Math.abs(lijevo - ciljLijevo) < 2) {
        ciljPomaka = null;
        cekanjaCilja = 0;
        return;
      }
      if (Math.abs(lijevo - zadnjiScrollLijevo) > 1 && cekanjaCilja < 8) {
        cekanjaCilja += 1;
        zadnjiScrollLijevo = lijevo;
        zakaziOtpustanjeCilja(cilj);
        return;
      }
      cekanjaCilja = 0;
      ciljPomaka = null;
      void poravnaj(indeks, false);
    }, 800);
  }

  async function poravnaj(cilj: number, glatko: boolean) {
    await tick();
    if (!klizac?.clientWidth) {
      ciljPomaka = null;
      otkaziTajmerCilja();
      return;
    }
    const lijevo = cilj * klizac.clientWidth;
    if (Math.abs(klizac.scrollLeft - lijevo) < 2) {
      ciljPomaka = null;
      otkaziTajmerCilja();
      return;
    }
    ciljPomaka = cilj;
    zadnjiScrollLijevo = klizac.scrollLeft;
    cekanjaCilja = 0;
    zakaziOtpustanjeCilja(cilj);
    klizac.scrollTo({
      left: lijevo,
      behavior: glatko && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant',
    });
  }

  function osigurajPoravnanje() {
    if (!klizac?.clientWidth) return;
    if (ciljPomaka !== null) {
      const ciljLijevo = ciljPomaka * klizac.clientWidth;
      if (Math.abs(klizac.scrollLeft - ciljLijevo) >= 2) return;
      otkaziTajmerCilja();
      ciljPomaka = null;
      cekanjaCilja = 0;
      return;
    }
    const ciljLijevo = indeks * klizac.clientWidth;
    if (Math.abs(klizac.scrollLeft - ciljLijevo) < 2) return;
    void poravnaj(indeks, false);
  }

  function poravnajNaSirinu(element: HTMLElement) {
    let sirina = element.clientWidth;
    const promatrac = new ResizeObserver(() => {
      const nova = element.clientWidth;
      if (nova === sirina) return;
      sirina = nova;
      void poravnaj(indeks, false);
    });
    promatrac.observe(element);
    return () => {
      promatrac.disconnect();
      otkaziTajmerCilja();
    };
  }

  function pomakni(pomak: number) {
    const cilj = Math.max(0, Math.min(poredak.length - 1, indeks + pomak));
    indeks = cilj;
    void poravnaj(cilj, true);
  }

  function listajTipkom(dogadaj: KeyboardEvent) {
    if (dogadaj.key === 'ArrowLeft' || dogadaj.key === 'ArrowRight') {
      dogadaj.preventDefault();
      pomakni(dogadaj.key === 'ArrowLeft' ? -1 : 1);
    }
  }
</script>

<section class="zanimljivosti" aria-label="Zanimljivosti o hrvatskom jeziku" aria-roledescription="klizač">
  <div class="zaglavlje">
    <h2>Zanimljivosti</h2>
    <div class="kontrole">
      <button type="button" aria-label="Prethodna zanimljivost" title="Prethodna zanimljivost" disabled={indeks === 0} onclick={() => pomakni(-1)} onkeydown={listajTipkom}><ChevronLeft size={20} aria-hidden="true" /></button>
      <span class="brojac" aria-live="polite">{indeks + 1} / {poredak.length}</span>
      <button type="button" aria-label="Sljedeća zanimljivost" title="Sljedeća zanimljivost" disabled={indeks === poredak.length - 1} onclick={() => pomakni(1)} onkeydown={listajTipkom}><ChevronRight size={20} aria-hidden="true" /></button>
    </div>
  </div>
  <div
    class="klizac"
    bind:this={klizac}
    {@attach poravnajNaSirinu}
    role="group"
    aria-label="Zanimljivosti o hrvatskom jeziku"
    onscroll={osigurajPoravnanje}
    onscrollend={osigurajPoravnanje}
  >
    {#each poredak as zanimljivost, redniBroj (zanimljivost.naslov)}
      <article aria-hidden={redniBroj !== indeks} inert={redniBroj !== indeks}>
        <h3>{zanimljivost.naslov}</h3>
        <p>{zanimljivost.tekst}</p>
      </article>
    {/each}
  </div>
</section>

<style>
  .zanimljivosti { min-width: 0; margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--boja-obrub); }
  .zaglavlje { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  h2 { margin: 0; font-size: 18px; }
  .kontrole { display: flex; align-items: center; gap: 6px; }
  button { display: grid; place-items: center; width: 40px; height: 40px; padding: 0; border: 1px solid var(--boja-obrub-jaci); border-radius: 6px; background: var(--boja-povrsina); color: var(--boja-tekst-osnovni); cursor: pointer; }
  button:disabled { opacity: 0.45; cursor: default; }
  .brojac { min-width: 54px; text-align: center; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--boja-tekst-sekundarni); }
  .klizac { display: grid; grid-auto-flow: column; grid-auto-columns: 100%; overflow-x: hidden; }
  article { min-width: 0; padding: 12px 4px; overflow-wrap: anywhere; }
  h3 { margin: 0 0 8px; font-size: 16px; color: var(--boja-tekst-naslov); }
  p { margin: 0; font-size: 14px; line-height: 1.6; color: var(--boja-tekst-sekundarni); }
</style>