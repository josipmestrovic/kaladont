import type { HandleClientError } from '@sveltejs/kit';
import { podaciKlijentskeGreske } from '$lib/klijentska-greska.js';
import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

export const handleError: HandleClientError = ({ event, status, message }) => {
  try {
    zabiljeziUmamiDogadjaj(
      'klijentska-greska',
      podaciKlijentskeGreske(status, event.url.pathname),
    );
  } catch {
    // Analitika ne smije sakriti izvornu grešku.
  }
  return { message };
};
