import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ZADANI_ULAZ_U_SLICI = '/app/alati/uvoz-rjecnika/dist/dopuna-propn.js';

async function nadjiUlaz(): Promise<string> {
  if (process.env.DOPUNA_PROPN_ENTRY?.trim()) {
    return process.env.DOPUNA_PROPN_ENTRY.trim();
  }
  const kandidati = [
    ZADANI_ULAZ_U_SLICI,
    path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../../../../skripte/uvoz-rjecnika/dist/dopuna-propn.js',
    ),
  ];
  for (const kandidat of kandidati) {
    try {
      await access(kandidat);
      return kandidat;
    } catch {
      // sljedeći kandidat
    }
  }
  throw new Error(
    'Dopuna PROPN nije pronađena. Očekivan je /app/alati/uvoz-rjecnika/dist/dopuna-propn.js ili lokalni dist.',
  );
}

async function glavno(): Promise<void> {
  const ulaz = await nadjiUlaz();
  console.log(`Pokrećem dopunu PROPN: ${ulaz}`);
  const kod = await new Promise<number>((resolve, reject) => {
    const dijete = spawn(process.execPath, [ulaz], {
      env: {
        ...process.env,
        HRLEX_PODACI_DIR: process.env.HRLEX_PODACI_DIR?.trim() || '/tmp/kaladont-hrlex',
      },
      stdio: 'inherit',
    });
    dijete.on('error', reject);
    dijete.on('close', (izlaz) => resolve(izlaz ?? 1));
  });
  if (kod !== 0) process.exitCode = kod;
}

glavno().catch((greska: unknown) => {
  console.error(greska instanceof Error ? greska.message : greska);
  process.exitCode = 1;
});
