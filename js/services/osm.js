/* Site officiel d'un lieu, lu dans ses étiquettes OpenStreetMap avec Nominatim.
   Une seule requête par lieu, à l'ouverture de sa fiche : le résultat est gardé
   (https://operations.osmfoundation.org/policies/nominatim/). */
import { fetchJSON } from './http.js';
import { safeUrl } from '../utils.js';

const LOOKUP = 'https://nominatim.openstreetmap.org/lookup';

/* « osmId » comme dans les fiches : N, W ou R suivi du numéro. Vide si le lieu
   n'a pas de site connu. */
export async function fetchWebsite(osmId) {
  const qs = new URLSearchParams({ osm_ids: osmId, extratags: '1', format: 'jsonv2' });
  const [place] = await fetchJSON(`${LOOKUP}?${qs}`);
  const tags = place?.extratags || {};
  return safeUrl((tags.website || tags['contact:website'] || '').split(';')[0]);
}
