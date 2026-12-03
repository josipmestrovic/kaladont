/**
 * Offline analiza završnih parova — „blizu sigurnom” po broju ubojica (#179 faza 1).
 * Read-only. Čista vlastita imena nisu igriva. Niska frekvencija ne može biti ubojica.
 *
 *   pnpm --filter posluzitelj exec tsx src/cli/analiziraj-sigurne-parove.ts --izlaz="C:\Users\Josip\Desktop\Kaladont-analiza-sigurnih-parova" --min-frekvencija=10
 *   opcionalno: --max-ubojica=50
 */
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { finished } from 'node:stream/promises';
import { and, asc, eq, gt } from 'drizzle-orm';
import { RIJECI_KALADONT, zadnjaDva } from 'zajednicko';
import { baza, zatvoriBazu } from '../baza/klijent.js';
import { konfiguracija } from '../konfiguracija.js';
import { rijeci, sigurnePocetneRijeci } from '../baza/shema.js';

const VELICINA_SERIJE = 50_000;
const PAR_KA = 'ka';
const ZADANI_MAX_UBOJICA = 50;
/** Riječi ispod ovoga ne računaju se kao A/B/C/S ni kao ubojice. */
const ZADANI_MIN_FREKVENCIJA = 10;

interface Oblik {
  rijec: string;
  prvaDva: string;
  zadnjaDva: string;
  grupe: string[];
  vrste: string[];
  frekvencija: number;
}

interface Ubojica {
  rijec: string;
  razlog: 'A prekida lanac' | 'A nema B' | 'B prekida lanac' | 'B nema C';
  primjerLanca: string[];
  frekvencija: number;
}

interface AnalizaPara {
  par: string;
  brojA: number;
  brojUbojica: number;
  skraceno: boolean;
  ubojice: Ubojica[];
  rijeciS: { rijec: string; frekvencija: number }[];
}

function argVrijednost(ime: string): string | undefined {
  return process.argv.find((a) => a.startsWith(`${ime}=`))?.slice(ime.length + 1);
}

function izlazDirektorij(): string {
  const arg = argVrijednost('--izlaz');
  if (!arg) {
    throw new Error('Navedi --izlaz=apsolutna_putanja');
  }
  return path.resolve(arg);
}

function maxUbojicaIzArgumenata(): number {
  const sirovo = argVrijednost('--max-ubojica');
  if (sirovo === undefined || sirovo === '') return ZADANI_MAX_UBOJICA;
  const n = Number(sirovo);
  if (!Number.isFinite(n) || n < 1) throw new Error(`Neispravan --max-ubojica=${sirovo}`);
  return Math.floor(n);
}

function minFrekvencijaIzArgumenata(): number {
  const sirovo = argVrijednost('--min-frekvencija');
  if (sirovo === undefined || sirovo === '') return ZADANI_MIN_FREKVENCIJA;
  const n = Number(sirovo);
  if (!Number.isFinite(n) || n < 0) throw new Error(`Neispravan --min-frekvencija=${sirovo}`);
  return Math.floor(n);
}

function bazaInfoBezLozinke(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.hostname}:${u.port || '5432'}${u.pathname}`;
  } catch {
    return '(nepoznato)';
  }
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function usporediHr(a: string, b: string): number {
  return a.localeCompare(b, 'hr');
}

class RjecnikIndeks {
  readonly oblici = new Map<string, Oblik>();
  readonly poPocetku = new Map<string, string[]>();
  readonly poZavrsetku = new Map<string, string[]>();
  safePool = new Set<string>();
  hash = '';
  brojOblika = 0;
  brojIznadPraga = 0;
  minFrekvencija = ZADANI_MIN_FREKVENCIJA;

  dodaj(o: Oblik): void {
    this.oblici.set(o.rijec, o);
    if (o.frekvencija >= this.minFrekvencija) this.brojIznadPraga += 1;
    let pref = this.poPocetku.get(o.prvaDva);
    if (!pref) {
      pref = [];
      this.poPocetku.set(o.prvaDva, pref);
    }
    pref.push(o.rijec);
    let suf = this.poZavrsetku.get(o.zadnjaDva);
    if (!suf) {
      suf = [];
      this.poZavrsetku.set(o.zadnjaDva, suf);
    }
    suf.push(o.rijec);
  }

  grupeZa(rijec: string): readonly string[] {
    return this.oblici.get(rijec)?.grupe ?? [];
  }

  frekvencijaZa(rijec: string): number {
    return this.oblici.get(rijec)?.frekvencija ?? 0;
  }

  /** Čisto vlastito ime — nije igrivo u javnim pravilima (DOPUSTI_VLASTITA_IMENA=false). */
  jeCistoVlastitoIme(rijec: string): boolean {
    const o = this.oblici.get(rijec);
    if (!o || o.vrste.length === 0) return false;
    return o.vrste.every((v) => v === 'vlastito_ime');
  }

  jeIgriva(rijec: string, iskoristene: ReadonlySet<string>): boolean {
    if (RIJECI_KALADONT.has(rijec)) return true;
    const o = this.oblici.get(rijec);
    if (!o) return false;
    if (this.jeCistoVlastitoIme(rijec)) return false;
    if (o.frekvencija < this.minFrekvencija) return false;
    if (o.grupe.length === 0) return true;
    return o.grupe.every((g) => !iskoristene.has(g));
  }

  *igriviNa(prefiks: string, iskoristene: ReadonlySet<string>): Generator<string> {
    if (prefiks === PAR_KA) {
      for (const k of RIJECI_KALADONT) {
        if (this.jeIgriva(k, iskoristene)) yield k;
      }
    }
    const lista = this.poPocetku.get(prefiks);
    if (!lista) return;
    for (const rijec of lista) {
      if (RIJECI_KALADONT.has(rijec)) continue;
      if (this.jeIgriva(rijec, iskoristene)) yield rijec;
    }
  }

  postojiIgrivNa(prefiks: string, iskoristene: ReadonlySet<string>): boolean {
    for (const _ of this.igriviNa(prefiks, iskoristene)) return true;
    return false;
  }

  unijaGrupa(bazaSet: ReadonlySet<string>, rijec: string): Set<string> {
    const next = new Set(bazaSet);
    if (RIJECI_KALADONT.has(rijec)) return next;
    for (const g of this.grupeZa(rijec)) next.add(g);
    return next;
  }
}

function prekidaLanac(rijec: string): boolean {
  return RIJECI_KALADONT.has(rijec);
}

/**
 * Skupi ubojice para P (prazne potrošene grupe).
 * Zaustavi nakon maxUbojica različitih riječi — dovoljno za rangiranje „malih” padova.
 */
function analizirajPar(idx: RjecnikIndeks, P: string, maxUbojica: number): AnalizaPara {
  const potrosene = new Set<string>();
  const ubojiceMap = new Map<string, Ubojica>();
  let brojA = 0;
  let skraceno = false;

  const dodaj = (u: Ubojica): boolean => {
    if (ubojiceMap.has(u.rijec)) return ubojiceMap.size >= maxUbojica;
    ubojiceMap.set(u.rijec, u);
    return ubojiceMap.size >= maxUbojica;
  };

  vanjska: for (const a of idx.igriviNa(P, potrosene)) {
    brojA += 1;
    if (prekidaLanac(a)) {
      if (
        dodaj({
          rijec: a,
          razlog: 'A prekida lanac',
          primjerLanca: [a],
          frekvencija: idx.frekvencijaZa(a),
        })
      ) {
        skraceno = true;
        break vanjska;
      }
      continue;
    }

    const U1 = idx.unijaGrupa(potrosene, a);
    const prefB = zadnjaDva(a);
    let imaB = false;
    for (const b of idx.igriviNa(prefB, U1)) {
      imaB = true;
      if (prekidaLanac(b)) {
        if (
          dodaj({
            rijec: b,
            razlog: 'B prekida lanac',
            primjerLanca: [a, b],
            frekvencija: idx.frekvencijaZa(b),
          })
        ) {
          skraceno = true;
          break vanjska;
        }
        continue;
      }
      const U2 = idx.unijaGrupa(U1, b);
      if (!idx.postojiIgrivNa(zadnjaDva(b), U2)) {
        if (
          dodaj({
            rijec: b,
            razlog: 'B nema C',
            primjerLanca: [a, b],
            frekvencija: idx.frekvencijaZa(b),
          })
        ) {
          skraceno = true;
          break vanjska;
        }
      }
    }
    if (!imaB) {
      if (
        dodaj({
          rijec: a,
          razlog: 'A nema B',
          primjerLanca: [a],
          frekvencija: idx.frekvencijaZa(a),
        })
      ) {
        skraceno = true;
        break vanjska;
      }
    }
  }

  const rijeciS = (idx.poZavrsetku.get(P) ?? [])
    .filter((rijec) => idx.jeIgriva(rijec, new Set()))
    .map((rijec) => ({ rijec, frekvencija: idx.frekvencijaZa(rijec) }))
    .sort((a, b) => b.frekvencija - a.frekvencija || usporediHr(a.rijec, b.rijec));

  const ubojice = [...ubojiceMap.values()].sort(
    (a, b) => a.frekvencija - b.frekvencija || usporediHr(a.rijec, b.rijec),
  );

  return {
    par: P,
    brojA,
    brojUbojica: ubojice.length,
    skraceno,
    ubojice,
    rijeciS,
  };
}

async function ucitajRjecnik(minFrekvencija: number): Promise<RjecnikIndeks> {
  const idx = new RjecnikIndeks();
  idx.minFrekvencija = minFrekvencija;
  const sha = createHash('sha256');
  let zadnjaRijec: string | undefined;
  let broj = 0;

  console.log(
    `Učitavam aktivni rječnik (f≥${minFrekvencija} za igrivost/ubojice; bez čistih vlastitih imena)…`,
  );
  while (true) {
    const uvjet = zadnjaRijec
      ? and(eq(rijeci.aktivna, true), gt(rijeci.rijec, zadnjaRijec))
      : eq(rijeci.aktivna, true);
    const serija = await baza
      .select({
        rijec: rijeci.rijec,
        prvaDva: rijeci.prvaDva,
        zadnjaDva: rijeci.zadnjaDva,
        grupe: rijeci.grupe,
        vrste: rijeci.vrste,
        frekvencija: rijeci.frekvencija,
      })
      .from(rijeci)
      .where(uvjet)
      .orderBy(asc(rijeci.rijec))
      .limit(VELICINA_SERIJE);
    if (serija.length === 0) break;

    for (const red of serija) {
      const oblik: Oblik = {
        rijec: red.rijec,
        prvaDva: red.prvaDva,
        zadnjaDva: red.zadnjaDva,
        grupe: red.grupe ?? [],
        vrste: red.vrste ?? [],
        frekvencija: red.frekvencija ?? 0,
      };
      idx.dodaj(oblik);
      sha.update(`${oblik.rijec}|${oblik.prvaDva}|${oblik.zadnjaDva}|${oblik.frekvencija}\n`);
      broj += 1;
    }
    zadnjaRijec = serija.at(-1)!.rijec;
    if (broj % 200_000 === 0) console.log(`  … ${broj} oblika`);
  }

  idx.brojOblika = broj;
  idx.hash = sha.digest('hex');
  const pool = await baza.select({ rijec: sigurnePocetneRijeci.rijec }).from(sigurnePocetneRijeci);
  idx.safePool = new Set(pool.map((r) => r.rijec));
  console.log(
    `Učitano ${broj} oblika, ${idx.brojIznadPraga} s f≥${minFrekvencija}, ${idx.safePool.size} safe-pool. Hash=${idx.hash.slice(0, 12)}…`,
  );
  return idx;
}

function kandidatniParovi(idx: RjecnikIndeks): string[] {
  const prazan = new Set<string>();
  const parovi: string[] = [];
  for (const P of idx.poZavrsetku.keys()) {
    if (P === PAR_KA) continue;
    let imaS = false;
    for (const r of idx.poZavrsetku.get(P) ?? []) {
      if (idx.jeIgriva(r, prazan)) {
        imaS = true;
        break;
      }
    }
    if (!imaS) continue;
    let imaA = false;
    for (const _ of idx.igriviNa(P, prazan)) {
      imaA = true;
      break;
    }
    if (!imaA) continue;
    parovi.push(P);
  }
  parovi.sort(usporediHr);
  return parovi;
}

/** Ubojica → koliko završetaka ubija. */
function indeksUbojicaPoParovima(analize: AnalizaPara[]): Map<string, { frekvencija: number; parovi: string[]; razlozi: Set<string> }> {
  const map = new Map<string, { frekvencija: number; parovi: string[]; razlozi: Set<string> }>();
  for (const a of analize) {
    if (a.skraceno) continue; // nepotpun popis — ne računaj u globalni utjecaj
    for (const u of a.ubojice) {
      let unos = map.get(u.rijec);
      if (!unos) {
        unos = { frekvencija: u.frekvencija, parovi: [], razlozi: new Set() };
        map.set(u.rijec, unos);
      }
      unos.parovi.push(a.par);
      unos.razlozi.add(u.razlog);
    }
  }
  return map;
}

function napisiHtml(
  putanja: string,
  meta: {
    timestamp: string;
    brojOblika: number;
    brojIznadPraga: number;
    minFrekvencija: number;
    hash: string;
    baza: string;
    naredba: string;
    maxUbojica: number;
    brojKandidata: number;
    brojSigurnih: number;
    brojBlizu: number;
  },
  rang: AnalizaPara[],
  ubojiceGlobalno: { rijec: string; frekvencija: number; parovi: string[]; razlozi: string[] }[],
): Promise<void> {
  const w = createWriteStream(putanja, { encoding: 'utf8' });
  w.write(`<!DOCTYPE html>
<html lang="hr">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Završeci i ubojice — Kaladont #179</title>
<style>
:root { --bg:#f6f3ee; --ink:#1c1917; --muted:#57534e; --accent:#0f766e; --border:#d6d3d1; --card:#fffdf9; --kill:#9f1239; }
* { box-sizing: border-box; }
body { margin:0; font-family:"Segoe UI",system-ui,sans-serif; background:linear-gradient(180deg,#ecfdf5,#f6f3ee 40%); color:var(--ink); line-height:1.4; }
header { padding:1.25rem clamp(1rem,3vw,2rem); background:rgba(255,253,249,.92); border-bottom:1px solid var(--border); position:sticky; top:0; z-index:5; }
h1 { margin:0 0 .4rem; font-size:clamp(1.3rem,2.4vw,1.85rem); }
.meta { color:var(--muted); font-size:.9rem; display:grid; gap:.15rem; }
.kontrole { display:flex; flex-wrap:wrap; gap:.75rem; align-items:center; margin-top:.85rem; }
input[type=search], select { padding:.5rem .7rem; border:1px solid var(--border); border-radius:8px; font-size:1rem; background:#fff; }
input[type=search] { flex:1 1 14rem; }
main { max-width:980px; margin:0 auto; padding:1rem clamp(1rem,3vw,2rem) 3rem; }
.objasni { background:var(--card); border:1px solid var(--border); border-radius:10px; padding:.85rem 1rem; margin:1rem 0; }
.objasni code { background:#f5f5f4; padding:.05rem .3rem; border-radius:4px; }
table { width:100%; border-collapse:collapse; font-size:.92rem; margin:1rem 0; background:var(--card); }
th, td { border:1px solid var(--border); padding:.4rem .55rem; text-align:left; vertical-align:top; }
th { background:#f5f5f4; }
.broj { font-variant-numeric:tabular-nums; font-weight:650; }
.broj.nula { color:var(--accent); }
.broj.malo { color:#a16207; }
.broj.puno { color:var(--kill); }
section.par { background:var(--card); border:1px solid var(--border); border-radius:10px; margin:.75rem 0; padding:.15rem .7rem .7rem; }
section.par > details > summary { cursor:pointer; font-size:1.05rem; font-weight:650; padding:.7rem .2rem; list-style:none; }
section.par > details > summary::-webkit-details-marker { display:none; }
section.par > details > summary::before { content:"▸ "; color:var(--accent); }
section.par > details[open] > summary::before { content:"▾ "; }
.kolone { display:grid; grid-template-columns:1fr 1fr; gap:1rem; }
@media (max-width:720px) { .kolone { grid-template-columns:1fr; } }
h3 { margin:.6rem 0 .35rem; font-size:.95rem; color:var(--muted); text-transform:uppercase; letter-spacing:.03em; }
ul.lista { margin:.2rem 0 .6rem; padding:0; list-style:none; columns:2 10rem; gap:.75rem; }
ul.lista li { break-inside:avoid; font-family:ui-monospace,Consolas,monospace; font-size:.88rem; padding:.1rem 0; }
ul.ubojice { columns:1; }
ul.ubojice li { margin:.25rem 0; }
.razlog { color:var(--kill); font-size:.8rem; }
.f { color:var(--muted); font-size:.78rem; }
.skriveno { display:none !important; }
footer { color:var(--muted); font-size:.85rem; padding:1rem clamp(1rem,3vw,2rem) 2rem; }
</style>
</head>
<body>
<header>
  <h1>Završeci i ubojice</h1>
  <div class="meta">
    <div>Issue #179 — offline; bez čistih vlastitih imena; f&lt;${meta.minFrekvencija} ne može biti ubojica</div>
    <div>Vrijeme: ${escapeHtml(meta.timestamp)}</div>
    <div>Igrivo: ${meta.brojIznadPraga.toLocaleString('hr')} / ${meta.brojOblika.toLocaleString('hr')} (f≥${meta.minFrekvencija}) · hash ${escapeHtml(meta.hash.slice(0, 16))}…</div>
    <div>Baza: ${escapeHtml(meta.baza)}</div>
    <div>Kandidata: ${meta.brojKandidata} · strogo sigurnih: <b>${meta.brojSigurnih}</b> · blizu (≤${meta.maxUbojica} ubojica): <b>${meta.brojBlizu}</b></div>
    <div><code>${escapeHtml(meta.naredba)}</code></div>
  </div>
  <div class="kontrole">
    <input id="pretraga" type="search" placeholder="Traži završetak, S ili ubojicu…" autocomplete="off"/>
    <label>Prikaži završetke s ≤
      <select id="max-prikaz">
        <option value="1">1</option>
        <option value="5">5</option>
        <option value="10" selected>10</option>
        <option value="20">20</option>
        <option value="50">50</option>
        <option value="9999">sve blizu</option>
      </select>
      ubojica
    </label>
  </div>
</header>
<main>
<div class="objasni">
  <p><b>Što gledaš:</b> završni par grafema (npr. <code>er</code>). Igra otvara riječju koja <em>završava</em> na taj par; prvi odgovor mora <em>počinjati</em> na isti par.</p>
  <p><b>Ubojica</b> = riječ zbog koje strogi lanac A→B→C pada (nema nastavka ili Kaladont prekida). Parovi su poredani od najmanje ubojica. Ako makneš šum iz rječnika, par može postati siguran.</p>
  <p><b>Filter:</b> čista vlastita imena i riječi s frekvencijom &lt; ${meta.minFrekvencija} <em>ne postoje</em> u ovoj analizi — ne mogu igrati ni ubiti par.</p>
  <p><b>Nema</b> punih stabala A/B/C — samo završetak, riječi na njemu (S), i popis ubojica.</p>
</div>
`);

  // Tablica rang
  w.write(`<h2>Rang završetaka (najmanje ubojica prvo)</h2>
<table>
<thead><tr><th>#</th><th>Završetak</th><th>Ubojica</th><th>A nastavaka</th><th>Riječi S</th><th>Primjer ubojica</th></tr></thead>
<tbody>
`);
  rang.forEach((a, i) => {
    const klasa = a.brojUbojica === 0 ? 'nula' : a.brojUbojica <= 10 ? 'malo' : 'puno';
    const oznaka = a.skraceno ? `${a.brojUbojica}+` : String(a.brojUbojica);
    const primjer = a.ubojice
      .slice(0, 3)
      .map((u) => u.rijec)
      .join(', ');
    w.write(`<tr data-par="${escapeHtml(a.par)}" data-ubojica="${a.skraceno ? 9999 : a.brojUbojica}">
<td>${i + 1}</td>
<td><a href="#par-${escapeHtml(a.par)}"><code>${escapeHtml(a.par)}</code></a></td>
<td class="broj ${klasa}">${oznaka}</td>
<td class="broj">${a.brojA.toLocaleString('hr')}</td>
<td class="broj">${a.rijeciS.length.toLocaleString('hr')}</td>
<td><code>${escapeHtml(primjer)}</code></td>
</tr>`);
  });
  w.write(`</tbody></table>\n`);

  // Globalne ubojice
  w.write(`<h2>Ubojice po utjecaju (koliko završetaka ubijaju)</h2>
<p>Samo iz parova s potpunim popisom (nije skraćeno na ${meta.maxUbojica}+). Korisno za čišćenje šuma.</p>
<details><summary>Top ubojice (${Math.min(100, ubojiceGlobalno.length)} od ${ubojiceGlobalno.length})</summary>
<table><thead><tr><th>Riječ</th><th>f</th><th>Ubija # završetaka</th><th>Završeci</th><th>Razlozi</th></tr></thead><tbody>
`);
  for (const u of ubojiceGlobalno.slice(0, 100)) {
    w.write(`<tr>
<td><code>${escapeHtml(u.rijec)}</code></td>
<td class="broj">${u.frekvencija.toLocaleString('hr')}</td>
<td class="broj">${u.parovi.length}</td>
<td>${u.parovi.map((p) => `<code>${escapeHtml(p)}</code>`).join(' ')}</td>
<td class="razlog">${escapeHtml(u.razlozi.join(', '))}</td>
</tr>`);
  }
  w.write(`</tbody></table></details>\n`);

  // Sekcije parova
  w.write(`<h2>Završeci — detalj</h2>\n`);
  for (const a of rang) {
    const search = [a.par, ...a.rijeciS.map((s) => s.rijec), ...a.ubojice.map((u) => u.rijec)].join(' ');
    const oznaka = a.skraceno ? `${a.brojUbojica}+` : String(a.brojUbojica);
    w.write(`<section class="par" id="par-${escapeHtml(a.par)}" data-par="${escapeHtml(a.par)}" data-ubojica="${a.skraceno ? 9999 : a.brojUbojica}" data-search="${escapeHtml(search)}">
<details>
<summary><code>${escapeHtml(a.par)}</code> — <span class="broj">${oznaka}</span> ubojica · ${a.rijeciS.length} S · ${a.brojA} A</summary>
<div class="kolone">
<div>
<h3>Riječi koje završavaju na „${escapeHtml(a.par)}” (S)</h3>
<ul class="lista">
`);
    for (const s of a.rijeciS) {
      w.write(`<li>${escapeHtml(s.rijec)} <span class="f">f=${s.frekvencija}</span></li>\n`);
    }
    w.write(`</ul>
</div>
<div>
<h3>Ubojice</h3>
`);
    if (a.ubojice.length === 0) {
      w.write(`<p><b>Nema ubojica — strogo siguran par.</b></p>`);
    } else {
      w.write(`<ul class="lista ubojice">`);
      for (const u of a.ubojice) {
        const lanac = u.primjerLanca.map((x) => escapeHtml(x)).join(' → ');
        w.write(`<li><code>${escapeHtml(u.rijec)}</code> <span class="f">f=${u.frekvencija}</span><br/><span class="razlog">${escapeHtml(u.razlog)}</span> · lanac: ${lanac}</li>\n`);
      }
      w.write(`</ul>`);
      if (a.skraceno) {
        w.write(`<p class="razlog">Popis skraćen na prvih ${meta.maxUbojica} ubojica — par ima još više.</p>`);
      }
    }
    w.write(`</div></div></details></section>\n`);
  }

  w.write(`</main>
<footer>Ručno kuriranje: pregledaj završetke s malo ubojica; šum u rječniku makni odvojeno. Ne uvozi automatski u safe pool.</footer>
<script>
const input = document.getElementById('pretraga');
const sel = document.getElementById('max-prikaz');
const sekcije = [...document.querySelectorAll('section.par')];
const redovi = [...document.querySelectorAll('table tbody tr[data-ubojica]')];
function osvjezi() {
  const q = (input.value || '').trim().toLowerCase().normalize('NFC');
  const max = Number(sel.value) || 9999;
  for (const s of sekcije) {
    const ub = Number(s.getAttribute('data-ubojica') || 9999);
    const blob = (s.getAttribute('data-search') || '').toLowerCase();
    const okUb = ub <= max;
    const okQ = !q || blob.includes(q) || (s.getAttribute('data-par')||'').toLowerCase().includes(q);
    s.classList.toggle('skriveno', !(okUb && okQ));
  }
  for (const r of redovi) {
    const ub = Number(r.getAttribute('data-ubojica') || 9999);
    const par = (r.getAttribute('data-par') || '').toLowerCase();
    const okUb = ub <= max;
    const okQ = !q || par.includes(q) || r.innerText.toLowerCase().includes(q);
    r.classList.toggle('skriveno', !(okUb && okQ));
  }
}
input.addEventListener('input', osvjezi);
sel.addEventListener('change', osvjezi);
osvjezi();
</script>
</body></html>
`);
  w.end();
  return finished(w);
}

async function glavno(): Promise<void> {
  const t0 = Date.now();
  const izlaz = izlazDirektorij();
  const maxUbojica = maxUbojicaIzArgumenata();
  const minFrekvencija = minFrekvencijaIzArgumenata();
  await mkdir(izlaz, { recursive: true });

  const idx = await ucitajRjecnik(minFrekvencija);
  const parovi = kandidatniParovi(idx);
  console.log(
    `Kandidatnih parova: ${parovi.length}; max ubojica: ${maxUbojica}; min f: ${minFrekvencija}`,
  );

  const analize: AnalizaPara[] = [];
  let i = 0;
  for (const P of parovi) {
    i += 1;
    if (i % 50 === 0 || i === parovi.length) {
      console.log(`  … ${i}/${parovi.length}`);
    }
    analize.push(analizirajPar(idx, P, maxUbojica));
  }

  analize.sort((a, b) => {
    const ca = a.skraceno ? maxUbojica + 1 : a.brojUbojica;
    const cb = b.skraceno ? maxUbojica + 1 : b.brojUbojica;
    if (ca !== cb) return ca - cb;
    if (b.rijeciS.length !== a.rijeciS.length) return b.rijeciS.length - a.rijeciS.length;
    return usporediHr(a.par, b.par);
  });

  const sigurni = analize.filter((a) => a.brojUbojica === 0);
  const blizu = analize.filter((a) => !a.skraceno && a.brojUbojica > 0);
  console.log(`Sigurnih: ${sigurni.length}; blizu (1–${maxUbojica}): ${blizu.length}; skraćeno: ${analize.filter((a) => a.skraceno).length}`);

  const ubMap = indeksUbojicaPoParovima(analize);
  const ubojiceGlobalno = [...ubMap.entries()]
    .map(([rijec, v]) => ({
      rijec,
      frekvencija: v.frekvencija,
      parovi: v.parovi.sort(usporediHr),
      razlozi: [...v.razlozi].sort(),
    }))
    .sort((a, b) => b.parovi.length - a.parovi.length || a.frekvencija - b.frekvencija || usporediHr(a.rijec, b.rijec));

  // Detalj samo za potpuno popisane (≤ max ubojica); skraćeni „50+” nisu za ručni pregled
  const detalj = analize.filter((a) => !a.skraceno);

  const naredba = `pnpm --filter posluzitelj exec tsx src/cli/analiziraj-sigurne-parove.ts --izlaz="${izlaz}" --max-ubojica=${maxUbojica} --min-frekvencija=${minFrekvencija}`;
  const timestamp = new Date().toISOString();
  const htmlPutanja = path.join(izlaz, 'izvjestaj.html');

  console.log(`Pišem HTML: ${htmlPutanja}`);
  await napisiHtml(
    htmlPutanja,
    {
      timestamp,
      brojOblika: idx.brojOblika,
      brojIznadPraga: idx.brojIznadPraga,
      minFrekvencija,
      hash: idx.hash,
      baza: bazaInfoBezLozinke(konfiguracija.BAZA_URL),
      naredba,
      maxUbojica,
      brojKandidata: parovi.length,
      brojSigurnih: sigurni.length,
      brojBlizu: blizu.length,
    },
    detalj,
    ubojiceGlobalno,
  );

  // TXT: završeci s malo ubojica + S
  const txtLinije: string[] = [
    '# Završeci poredani po broju ubojica',
    `# max-ubojica=${maxUbojica}; min-frekvencija=${minFrekvencija}; bez čistih vlastitih imena`,
    '',
  ];
  for (const a of detalj) {
    txtLinije.push(`## ${a.par}  (ubojica: ${a.brojUbojica}, S: ${a.rijeciS.length})`);
    txtLinije.push('# ubojice:');
    for (const u of a.ubojice) {
      txtLinije.push(`- ${u.rijec}\t${u.razlog}\t${u.primjerLanca.join('→')}\tf=${u.frekvencija}`);
    }
    txtLinije.push('# S:');
    for (const s of [...a.rijeciS].sort((x, y) => usporediHr(x.rijec, y.rijec))) {
      txtLinije.push(s.rijec);
    }
    txtLinije.push('');
  }
  const txtPutanja = path.join(izlaz, 'pocetne-rijeci.txt');
  await writeFile(txtPutanja, txtLinije.join('\n'), 'utf8');

  // TXT ubojice po utjecaju
  const txtUbojice = path.join(izlaz, 'ubojice-po-utjecaju.txt');
  await writeFile(
    txtUbojice,
    [
      '# Ubojica\tfrekvencija\tbroj_zavrsetaka\tzavršeci',
      ...ubojiceGlobalno.map(
        (u) => `${u.rijec}\t${u.frekvencija}\t${u.parovi.length}\t${u.parovi.join(',')}`,
      ),
    ].join('\n'),
    'utf8',
  );

  const sazetakPutanja = path.join(izlaz, 'sazetak.json');
  await writeFile(
    sazetakPutanja,
    JSON.stringify(
      {
        issue: 179,
        nacin: 'ubojice-min-frekvencija-bez-vlastitih-imena',
        timestamp,
        trajanjeMs: Date.now() - t0,
        maxUbojica,
        minFrekvencija,
        brojAktivnihOblika: idx.brojOblika,
        brojIznadPraga: idx.brojIznadPraga,
        hashRjecnika: idx.hash,
        brojKandidatnihParova: parovi.length,
        brojSigurnihParova: sigurni.length,
        brojBlizu: blizu.length,
        topZavrsetci: detalj.slice(0, 40).map((a) => ({
          par: a.par,
          brojUbojica: a.brojUbojica,
          brojS: a.rijeciS.length,
          brojA: a.brojA,
          ubojice: a.ubojice.map((u) => u.rijec),
          primjeriS: a.rijeciS.slice(0, 15).map((s) => s.rijec),
        })),
        topUbojice: ubojiceGlobalno.slice(0, 40),
        naredba,
        artefakti: { html: htmlPutanja, txt: txtPutanja, ubojiceTxt: txtUbojice },
      },
      null,
      2,
    ),
    'utf8',
  );

  // makni stari safe-pool file ili prepisi kratko
  await writeFile(
    path.join(izlaz, 'safe-pool-neprolazni.txt'),
    '# (ovaj prolaz fokusira ubojice završetaka; safe-pool usporedba nije glavni output)\n',
    'utf8',
  );

  console.log('');
  console.log('=== GOTOVO ===');
  console.log(`Sigurnih: ${sigurni.length}; blizu: ${blizu.length}`);
  console.log(`Top završeci: ${detalj.slice(0, 10).map((a) => `${a.par}(${a.brojUbojica})`).join(', ')}`);
  console.log(`Trajanje: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log(`HTML: ${htmlPutanja}`);
}

void glavno()
  .catch((greska: unknown) => {
    console.error(greska instanceof Error ? greska.stack ?? greska.message : greska);
    process.exitCode = 1;
  })
  .finally(() => zatvoriBazu());
