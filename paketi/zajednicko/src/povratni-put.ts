const DOPUSTENI_STATICNI_POVRATNI_PUTEVI = new Set([
  '/',
  '/admin',
  '/admin/analitika',
  '/admin/prijave',
  '/admin/rjecnik',
  '/avatar-dokaz',
  '/dovrsi-registraciju',
  '/izazovi',
  '/ljestvica',
  '/ljestvice',
  '/misije',
  '/misljenja-korisnika',
  '/novosti',
  '/o-igri',
  '/obavijesti',
  '/pomoc',
  '/postavke',
  '/potvrda-emaila',
  '/potvrdi-email',
  '/povijest',
  '/povratne-informacije',
  '/pravila',
  '/pravila-kaladonta',
  '/prijava',
  '/privatnost',
  '/profil',
  '/profil/avatar',
  '/racuni/resetiraj-lozinku',
  '/red',
  '/registracija',
  '/soba/kreiraj',
  '/trening',
  '/uvjeti',
  '/zaboravljena-lozinka',
  '/zagrijavanje',
  '/zahvala',
  '/zahvala-za-informacije',
]);

const UUID_SEGMENT = '[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const DOPUSTENI_DINAMICKI_POVRATNI_PUTEVI = [
  new RegExp(`^/partija/${UUID_SEGMENT}$`, 'i'),
  new RegExp(`^/partija/arhiva/${UUID_SEGMENT}$`, 'i'),
  new RegExp(`^/profil/javni/${UUID_SEGMENT}$`, 'i'),
  /^\/pravila-kaladonta\/[a-z0-9-]+$/i,
  /^\/soba\/[a-z0-9]{6}$/i,
];

function odmotajPut(ulaz: string): string | null {
  let trenutan = ulaz;
  for (let dubina = 0; dubina < 4; dubina += 1) {
    try {
      const sljedeci = decodeURIComponent(trenutan);
      if (sljedeci === trenutan) return trenutan;
      trenutan = sljedeci;
    } catch {
      return null;
    }
  }
  return /%[0-9a-f]{2}/i.test(trenutan) ? null : trenutan;
}

/** Dopušta samo postojeće lokalne SvelteKit odredište, bez open redirecta ili path confusiona. */
export function jeSiguranPovratniPut(put: string): boolean {
  if (
    put.length > 300 ||
    !put.startsWith('/') ||
    put.startsWith('//') ||
    /[\\\u0000-\u001f\u007f]/.test(put)
  ) {
    return false;
  }
  try {
    const dekodirano = odmotajPut(put);
    if (!dekodirano) return false;
    if (
      dekodirano.startsWith('//') ||
      dekodirano.includes('\\') ||
      /[\u0000-\u001f\u007f]/.test(dekodirano)
    ) {
      return false;
    }
    const url = new URL(put, 'https://kaladont.local');
    if (url.origin !== 'https://kaladont.local') return false;

    const sirovaPutanja = put.split(/[?#]/, 1)[0] ?? '';
    const putanja = odmotajPut(sirovaPutanja);
    if (!putanja || putanja.includes('//') || putanja.includes('\\')) return false;
    if (putanja.split('/').some((dio) => dio === '.' || dio === '..')) return false;
    const bezZavrsneKose = putanja.length > 1 ? putanja.replace(/\/+$/, '') : putanja;
    return (
      DOPUSTENI_STATICNI_POVRATNI_PUTEVI.has(bezZavrsneKose) ||
      DOPUSTENI_DINAMICKI_POVRATNI_PUTEVI.some((uzorak) => uzorak.test(bezZavrsneKose))
    );
  } catch {
    return false;
  }
}
