import type { KrajPartije } from 'zajednicko';
import { jeRegistriranKorisnik } from './identitet.js';
import { dohvatiStanjeMisija } from './misije-klijent.js';
import {
  primijeniMetrikeNaGostPohranu,
  spremiGostMisijePohranu,
  uskladiGostPohranuSaStanjem,
} from './misije-gost-pohrana.js';
import { osigurajProfil, stanjeProfila } from './stanje-profila.svelte.js';

/** Nakon završetka igre gost ažurira lokalni prikaz iz serverskih metrika. */
export async function zabiljeziGostMisijeIzKraja(kraj: KrajPartije): Promise<void> {
  if (jeRegistriranKorisnik() || !kraj.metrikeMisijaGosta) return;
  try {
    await osigurajProfil();
    const igracId = stanjeProfila.profil?.igracId;
    if (!igracId) return;
    const stanje = await dohvatiStanjeMisija();
    let pohrana = uskladiGostPohranuSaStanjem(igracId, stanje);
    pohrana = primijeniMetrikeNaGostPohranu(pohrana, stanje, kraj.metrikeMisijaGosta);
    spremiGostMisijePohranu(pohrana);
  } catch {
    // Lokalni prikaz nije kritičan za završetak igre.
  }
}
