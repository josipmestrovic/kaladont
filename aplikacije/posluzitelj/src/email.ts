/** Adapter za razvojni log ili Resend slanje, ovisno o okruženju. */
import { createHash } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import { konfiguracija } from './konfiguracija.js';

export interface PorukaEmaila {
  predmet: string;
  tekst: string;
  html?: string;
  zaglavlja?: Record<string, string>;
}

export interface PoslaniTestniEmail {
  prima: string;
  predmet: string;
  tekst: string;
  html?: string;
  kontekst?: string;
}

type TestniUmasnik = {
  poruke: PoslaniTestniEmail[];
  prijeZapisa?: () => void | Promise<void>;
};

type KodEmailProvidera = 'mreza' | 'zahtjev' | 'ovlast' | 'rate_limit' | 'usluga' | 'nepoznato';

export class EmailProviderGreska extends Error {
  constructor(
    readonly status: number | null,
    readonly kod: KodEmailProvidera,
  ) {
    super(status == null
      ? 'Slanje emaila nije uspjelo zbog mrežne greške.'
      : `Resend slanje nije uspjelo (HTTP ${status}).`);
    this.name = 'EmailProviderGreska';
  }
}

export type IshodSlanjaEmaila = 'poslano' | 'odbijeno' | 'nepotvrdeno';

let testniUmasnik: TestniUmasnik | null = null;

/** Test-only: uhvati stvarne poruke bez logiranja tajni. */
export function postaviTestniEmailUmasnik(
  opcije: { prijeZapisa?: () => void | Promise<void> } = {},
): PoslaniTestniEmail[] {
  testniUmasnik = { poruke: [], prijeZapisa: opcije.prijeZapisa };
  return testniUmasnik.poruke;
}

export function ocistiTestniEmailUmasnik(): void {
  testniUmasnik = null;
}

export function dohvatiTestneEmaile(): readonly PoslaniTestniEmail[] {
  return testniUmasnik?.poruke ?? [];
}

/** Izvuci `token` query parametar iz poveznice u tijelu maila (za testove). */
export function izvuciTokenIzEmailPoveznice(tekst: string, imeParametara = 'token'): string | null {
  const uzorak = new RegExp(`[?&]${imeParametara}=([^\\s&#]+)`);
  const pogodak = tekst.match(uzorak);
  if (!pogodak?.[1]) return null;
  try {
    return decodeURIComponent(pogodak[1]);
  } catch {
    return pogodak[1];
  }
}

function hashZaLog(vrijednost: string): string {
  return createHash('sha256').update(vrijednost.trim().toLowerCase()).digest('hex').slice(0, 12);
}

function htmlTekst(tekst: string): string {
  return tekst
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function osnovniHtml(naslov: string, sadrzaj: string): string {
  return `<!doctype html>
<html lang="hr">
  <body style="margin:0;padding:24px;background:#fdfaf2;color:#1a1815;font-family:Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5ddc8;border-radius:16px;overflow:hidden;">
      <tr><td style="padding:28px 32px;background:#1d6f5c;color:#ffffff;"><strong style="font-size:28px;line-height:1;">Kaladont</strong><br><span style="font-size:14px;">Hrvatska igra riječi</span></td></tr>
      <tr><td style="padding:32px;font-size:16px;line-height:1.6;">${sadrzaj}</td></tr>
      <tr><td style="padding:20px 32px;background:#fdfaf2;color:#5c554a;font-size:13px;line-height:1.5;">${htmlTekst(naslov)}<br>Kaladont</td></tr>
    </table>
  </body>
</html>`;
}

export function porukaPotvrdeEmaila(poveznica: string, noviEmail = false): PorukaEmaila {
  const naslov = noviEmail ? 'Potvrdi novu email adresu' : 'Dobro došao/la u Kaladont';
  const uvod = noviEmail
    ? 'Zatražio/la si promjenu email adrese za svoj Kaladont račun.'
    : 'Još jedan korak i spreman/spremna si za igru.';
  return {
    predmet: naslov,
    tekst: `${uvod}\n\nPotvrdi email adresu ovom poveznicom (vrijedi 24 sata):\n${poveznica}\n\nVidimo se u igri,\nKaladont`,
    html: osnovniHtml(
      naslov,
      `<h1 style="margin:0 0 16px;color:#1d6f5c;font-size:26px;">${naslov}</h1><p style="margin:0 0 20px;">${uvod}</p><p style="margin:0 0 24px;">Poveznica vrijedi 24 sata.</p><p style="margin:0 0 28px;"><a href="${poveznica}" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#1d6f5c;color:#ffffff;font-weight:700;text-decoration:none;">Potvrdi email adresu</a></p><p style="margin:0;color:#5c554a;font-size:14px;">Ako gumb ne radi, otvori ovu poveznicu:<br><a href="${poveznica}" style="color:#1d6f5c;word-break:break-all;">${poveznica}</a></p>`,
    ),
  };
}

export interface SadrzajIzdanjaZaEmail {
  naslov: string;
  datumHr: string;
  stavke: readonly string[];
  poveznicaNovosti: string;
  poveznicaOdjave: string;
  /**
   * Neobavezan prekid sadržaja (izdanja.json › email): vlastiti predmet,
   * uvod, natpis na gumbu i poveznica gumba. Bez njih ostaje zadani ton.
   */
  predmet?: string;
  uvod?: string;
  gumb?: string;
  poveznicaNaslovna?: string;
}

/** Uvodni tekst maila: čuva lomljenje redaka, a „Kaladont.hr” povezuje na naslovnicu. */
function uvodUHtml(uvod: string, poveznicaNaslovna?: string): string {
  let tekst = htmlTekst(uvod).replaceAll('\n', '<br>');
  if (poveznicaNaslovna) {
    tekst = tekst.replaceAll(
      'Kaladont.hr',
      `<a href="${htmlTekst(poveznicaNaslovna)}" style="color:#1d6f5c;font-weight:700;">Kaladont.hr</a>`,
    );
  }
  return tekst;
}

export function porukaNovogIzdanja(izdanje: SadrzajIzdanjaZaEmail): PorukaEmaila {
  const stavkeTekst = izdanje.stavke.map((stavka) => `- ${stavka}`).join('\n');
  const stavkeHtml = izdanje.stavke
    .map((stavka) => `<li>${htmlTekst(stavka)}</li>`)
    .join('');
  if (izdanje.predmet || izdanje.uvod) {
    const predmet = izdanje.predmet ?? izdanje.naslov;
    const uvod = izdanje.uvod ?? izdanje.naslov;
    const gumb = izdanje.gumb ?? 'Pogledaj novosti';
    const poveznicaGumba = izdanje.poveznicaNaslovna ?? izdanje.poveznicaNovosti;
    return {
      predmet,
      tekst: `${uvod}\n\n${stavkeTekst}\n\nSve novosti: ${izdanje.poveznicaNovosti}\nIsprobaj: ${poveznicaGumba}\n\nOdjava od obavijesti o izdanjima: ${izdanje.poveznicaOdjave}\n\nKaladont`,
      html: osnovniHtml(
        predmet,
        `<h1 style="margin:0 0 16px;color:#1d6f5c;font-size:26px;">${htmlTekst(predmet)}</h1><p style="margin:0 0 20px;">${uvodUHtml(uvod, izdanje.poveznicaNaslovna)}</p><ul style="margin:0 0 24px;padding-left:20px;">${stavkeHtml}</ul><p style="margin:0 0 28px;">vidi sve ovdje — <a href="${htmlTekst(izdanje.poveznicaNovosti)}" style="color:#1d6f5c;font-weight:700;">Novosti</a></p><p style="margin:0 0 28px;"><a href="${htmlTekst(poveznicaGumba)}" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#1d6f5c;color:#ffffff;font-weight:700;text-decoration:none;">${htmlTekst(gumb)}</a></p><p style="margin:0;color:#5c554a;font-size:14px;">Ako ne želiš ove obavijesti, <a href="${htmlTekst(izdanje.poveznicaOdjave)}" style="color:#1d6f5c;">odjavi se</a>. Potvrde računa i reset lozinke i dalje stižu.</p>`,
      ),
    };
  }
  const naslov = htmlTekst(izdanje.naslov);
  return {
    predmet: izdanje.naslov,
    tekst: `${izdanje.naslov}\n${izdanje.datumHr}\n\n${stavkeTekst}\n\nNovosti: ${izdanje.poveznicaNovosti}\n\nOdjava od obavijesti o izdanjima: ${izdanje.poveznicaOdjave}\n\nKaladont`,
    html: osnovniHtml(
      izdanje.naslov,
      `<h1 style="margin:0 0 8px;color:#1d6f5c;font-size:26px;">${naslov}</h1><p style="margin:0 0 20px;color:#5c554a;">${htmlTekst(izdanje.datumHr)}</p><ul style="margin:0 0 28px;padding-left:20px;">${stavkeHtml}</ul><p style="margin:0 0 28px;"><a href="${htmlTekst(izdanje.poveznicaNovosti)}" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#1d6f5c;color:#ffffff;font-weight:700;text-decoration:none;">Pogledaj novosti</a></p><p style="margin:0;color:#5c554a;font-size:14px;">Ako ne želiš ove obavijesti, <a href="${htmlTekst(izdanje.poveznicaOdjave)}" style="color:#1d6f5c;">odjavi se</a>. Potvrde računa i reset lozinke i dalje stižu.</p>`,
    ),
  };
}

export function porukaResetaLozinke(poveznica: string): PorukaEmaila {
  const naslov = 'Zatražena je promjena lozinke';
  return {
    predmet: naslov,
    tekst: `Bok!\n\nNetko je zatražio promjenu lozinke za ovaj Kaladont račun. Ako si to bio/bila ti, postavi novu lozinku ovom poveznicom (vrijedi 24 sata):\n${poveznica}\n\nAko nisi zatražio/la promjenu, ne trebaš ništa poduzeti. Tvoja trenutačna lozinka ostaje nepromijenjena.\n\nKaladont`,
    html: osnovniHtml(
      naslov,
      `<h1 style="margin:0 0 16px;color:#1d6f5c;font-size:26px;">Promjena lozinke</h1><p style="margin:0 0 20px;">Netko je zatražio promjenu lozinke za ovaj Kaladont račun.</p><p style="margin:0 0 24px;">Ako si to bio/bila ti, postavi novu lozinku. Poveznica vrijedi 24 sata.</p><p style="margin:0 0 28px;"><a href="${poveznica}" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#1d6f5c;color:#ffffff;font-weight:700;text-decoration:none;">Postavi novu lozinku</a></p><p style="margin:0 0 16px;color:#5c554a;font-size:14px;">Ako gumb ne radi, otvori ovu poveznicu:<br><a href="${poveznica}" style="color:#1d6f5c;word-break:break-all;">${poveznica}</a></p><p style="margin:0;padding:16px;border-left:4px solid #e4572e;background:#fdfaf2;font-size:14px;">Ako nisi zatražio/la promjenu, ne trebaš ništa poduzeti. Tvoja trenutačna lozinka ostaje nepromijenjena.</p>`,
    ),
  };
}

export interface OpcijeSlanjaEmaila {
  /** Resend Idempotency-Key: ponovni pokušaj iste poruke ne šalje duplikat. */
  kljucIdempotencije?: string;
}

export async function posaljiEmail(
  log: FastifyBaseLogger,
  prima: string,
  poruka: PorukaEmaila | string,
  kontekst?: string,
  opcije: OpcijeSlanjaEmaila = {},
): Promise<void> {
  const email =
    typeof poruka === 'string' ? { predmet: 'Kaladont obavijest', tekst: poruka } : poruka;
  const primatelj = prima.trim().toLowerCase();

  if (testniUmasnik) {
    await testniUmasnik.prijeZapisa?.();
    testniUmasnik.poruke.push({
      prima: primatelj,
      predmet: email.predmet,
      tekst: email.tekst,
      html: email.html,
      kontekst,
    });
    return;
  }

  if (!konfiguracija.EMAIL_API_KLJUC) {
    // Bez tijela i adrese — confirmation tokeni i email ne smiju u logove.
    log.info(
      { primaHash: hashZaLog(primatelj), predmet: email.predmet, kontekst: kontekst ?? null },
      '[dev-email] poruka pripremljena',
    );
    return;
  }

  let odgovor: Response;
  try {
    odgovor = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${konfiguracija.EMAIL_API_KLJUC}`,
        'Content-Type': 'application/json',
        ...(opcije.kljucIdempotencije
          ? { 'Idempotency-Key': opcije.kljucIdempotencije }
          : {}),
      },
      body: JSON.stringify({
        from: konfiguracija.EMAIL_POSILJATELJ,
        to: [primatelj],
        subject: email.predmet,
        text: email.tekst,
        ...(email.html ? { html: email.html } : {}),
        ...(email.zaglavlja ? { headers: email.zaglavlja } : {}),
      }),
    });
  } catch {
    throw new EmailProviderGreska(null, 'mreza');
  }

  if (!odgovor.ok) {
    const kod = kodEmailProvideraZaStatus(odgovor.status);
    log.error({ status: odgovor.status, kod, kontekst: kontekst ?? null }, 'Resend nije prihvatio email');
    throw new EmailProviderGreska(odgovor.status, kod);
  }
}

function kodEmailProvideraZaStatus(status: number): KodEmailProvidera {
  if (status === 429) return 'rate_limit';
  if (status === 401 || status === 403) return 'ovlast';
  if (status >= 500) return 'usluga';
  if (status >= 400) return 'zahtjev';
  return 'nepoznato';
}

export async function pokusajPoslatiEmail(
  log: FastifyBaseLogger,
  prima: string,
  poruka: PorukaEmaila | string,
  kontekst: string,
  opcije: OpcijeSlanjaEmaila = {},
): Promise<boolean> {
  return (await pokusajPoslatiEmailDetaljno(
    log,
    prima,
    poruka,
    kontekst,
    opcije,
  )) === 'poslano';
}

export function smijePonovitiSlanjeEmaila(greska: unknown): boolean {
  return greska instanceof EmailProviderGreska
    && (greska.status === null || greska.status === 429 || greska.status >= 500);
}

export async function pokusajPoslatiEmailDetaljno(
  log: FastifyBaseLogger,
  prima: string,
  poruka: PorukaEmaila | string,
  kontekst: string,
  opcije: OpcijeSlanjaEmaila = {},
): Promise<IshodSlanjaEmaila> {
  try {
    await posaljiEmail(log, prima, poruka, kontekst, opcije);
    return 'poslano';
  } catch (greska) {
    log.error({ greska, kontekst }, 'Ishod slanja emaila nije uspješan');
    if (smijePonovitiSlanjeEmaila(greska)) return 'nepotvrdeno';
    return 'odbijeno';
  }
}
