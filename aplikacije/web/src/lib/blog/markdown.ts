/**
 * Uzak Markdown za blog: naslovi, odlomci, liste, podebljano i poveznice.
 * Sirovi HTML ostaje običan tekst.
 */

export type InlineDio =
  | { vrsta: 'tekst'; tekst: string }
  | { vrsta: 'jako'; tekst: string }
  | { vrsta: 'kursiv'; tekst: string }
  | { vrsta: 'poveznica'; tekst: string; href: string };

export type MarkdownBlok =
  | { vrsta: 'p' | 'h2' | 'h3'; dijelovi: InlineDio[] }
  | { vrsta: 'ul' | 'ol'; stavke: InlineDio[][] };

function siguranHref(href: string): string | null {
  if (href.startsWith('/') && !href.startsWith('//') && !href.includes('\\')) return href;
  if (href.startsWith('https://') && !/[\s"<>]/.test(href)) return href;
  return null;
}

function inline(izvor: string): InlineDio[] {
  const dijelovi: InlineDio[] = [];
  let ostatak = izvor;
  let tekst = '';
  const odloziTekst = () => {
    if (!tekst) return;
    dijelovi.push({ vrsta: 'tekst', tekst });
    tekst = '';
  };

  while (ostatak.length > 0) {
    const poveznica = ostatak.match(/^\[([^\]]+)\]\(([^)\s]+)\)/);
    if (poveznica) {
      odloziTekst();
      const href = siguranHref(poveznica[2] ?? '');
      const natpis = poveznica[1] ?? '';
      dijelovi.push(href ? { vrsta: 'poveznica', tekst: natpis, href } : { vrsta: 'tekst', tekst: natpis });
      ostatak = ostatak.slice(poveznica[0].length);
      continue;
    }
    const podebljano = ostatak.match(/^\*\*([^*]+)\*\*/);
    if (podebljano) {
      odloziTekst();
      dijelovi.push({ vrsta: 'jako', tekst: podebljano[1] ?? '' });
      ostatak = ostatak.slice(podebljano[0].length);
      continue;
    }
    const kurziv = ostatak.match(/^\*([^*]+)\*/);
    if (kurziv) {
      odloziTekst();
      dijelovi.push({ vrsta: 'kursiv', tekst: kurziv[1] ?? '' });
      ostatak = ostatak.slice(kurziv[0].length);
      continue;
    }
    tekst += ostatak[0] ?? '';
    ostatak = ostatak.slice(1);
  }
  odloziTekst();
  return dijelovi;
}

function vrstaStavke(linija: string): 'ul' | 'ol' | null {
  if (/^[-*]\s+\S/.test(linija)) return 'ul';
  if (/^\d+\.\s+\S/.test(linija)) return 'ol';
  return null;
}

function tekstStavke(linija: string): string {
  return linija.replace(/^([-*]|\d+\.)\s+/, '');
}

function jeNaslov(linija: string): boolean {
  return /^#{1,3}\s+\S/.test(linija);
}

export function blokoviMarkdowna(izvor: string): MarkdownBlok[] {
  const linije = izvor.replace(/\r\n/g, '\n').split('\n');
  const blokovi: MarkdownBlok[] = [];
  let indeks = 0;

  while (indeks < linije.length) {
    const linija = linije[indeks] ?? '';
    if (linija.trim() === '') {
      indeks += 1;
      continue;
    }

    const naslov = linija.match(/^(#{1,3})\s+(.+)$/);
    if (naslov) {
      const razina = (naslov[1]?.length ?? 2) === 1 ? 'h2' : naslov[1]?.length === 3 ? 'h3' : 'h2';
      blokovi.push({ vrsta: razina, dijelovi: inline((naslov[2] ?? '').trim()) });
      indeks += 1;
      continue;
    }

    const vrsta = vrstaStavke(linija.trim());
    if (vrsta) {
      const stavke: InlineDio[][] = [];
      while (indeks < linije.length && vrstaStavke((linije[indeks] ?? '').trim()) === vrsta) {
        stavke.push(inline(tekstStavke((linije[indeks] ?? '').trim())));
        indeks += 1;
      }
      blokovi.push({ vrsta, stavke });
      continue;
    }

    const odlomak: string[] = [];
    while (
      indeks < linije.length &&
      (linije[indeks] ?? '').trim() !== '' &&
      !jeNaslov((linije[indeks] ?? '').trim()) &&
      !vrstaStavke((linije[indeks] ?? '').trim())
    ) {
      odlomak.push((linije[indeks] ?? '').trim());
      indeks += 1;
    }
    blokovi.push({ vrsta: 'p', dijelovi: inline(odlomak.join(' ')) });
  }

  return blokovi;
}

function escapeHtml(tekst: string): string {
  return tekst
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function jeLista(blok: MarkdownBlok): blok is { vrsta: 'ul' | 'ol'; stavke: InlineDio[][] } {
  return blok.vrsta === 'ul' || blok.vrsta === 'ol';
}

function htmlInline(dijelovi: InlineDio[]): string {
  return dijelovi
    .map((dio) => {
      if (dio.vrsta === 'jako') return `<strong>${escapeHtml(dio.tekst)}</strong>`;
      if (dio.vrsta === 'kursiv') return `<em>${escapeHtml(dio.tekst)}</em>`;
      if (dio.vrsta === 'poveznica') return `<a href="${escapeHtml(dio.href)}">${escapeHtml(dio.tekst)}</a>`;
      return escapeHtml(dio.tekst);
    })
    .join('');
}

/** HTML prikaz blokova, za testove i usporedbu. Stranica crta blokove bez {@html}. */
export function htmlMarkdowna(izvor: string): string {
  return blokoviMarkdowna(izvor)
    .map((blok) => {
      if (jeLista(blok)) {
        return `<${blok.vrsta}>${blok.stavke.map((stavka) => `<li>${htmlInline(stavka)}</li>`).join('')}</${blok.vrsta}>`;
      }
      return `<${blok.vrsta}>${htmlInline(blok.dijelovi)}</${blok.vrsta}>`;
    })
    .join('');
}
