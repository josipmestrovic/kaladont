import { stranicaPopisa, sveObjave } from '$lib/blog/ucitaj.js';
import type { PageServerLoad } from './$types.js';

export const load: PageServerLoad = ({ url }) => {
  const raw = url.searchParams.get('stranica');
  const broj = raw === null ? 1 : Number(raw);
  return stranicaPopisa(sveObjave(), Number.isInteger(broj) ? broj : 1);
};
