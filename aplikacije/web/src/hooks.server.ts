import type { HandleServerError } from '@sveltejs/kit';
import { zapisGreskePosluzitelja } from '$lib/zapis-greske-posluzitelja.js';

export const handleError: HandleServerError = ({ error, event, status, message }) => {
  try {
    zapisGreskePosluzitelja({
      status,
      metoda: event.request.method,
      putanja: event.url.pathname,
      upit: event.url.search,
      userAgent: event.request.headers.get('user-agent'),
      poruka: error instanceof Error ? error.message : message,
      stack: error instanceof Error ? error.stack : undefined,
    });
  } catch {
    // Zapis ne smije sakriti izvornu grešku.
  }
  return { message };
};
