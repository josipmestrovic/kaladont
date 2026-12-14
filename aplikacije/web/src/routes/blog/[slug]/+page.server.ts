import { error } from '@sveltejs/kit';
import { objavaPoSlugu, slicne, sveObjave } from '$lib/blog/ucitaj.js';
import type { PageServerLoad } from './$types.js';

export const load: PageServerLoad = ({ params }) => {
  const objava = objavaPoSlugu(params.slug);
  if (!objava) error(404, 'Objava nije pronađena.');
  return {
    objava,
    slicne: slicne(sveObjave(), objava.slug),
  };
};
