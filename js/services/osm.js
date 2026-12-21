/* Site officiel d'un lieu, lu dans ses étiquettes OpenStreetMap avec Nominatim.
   Règles d'usage : https://operations.osmfoundation.org/policies/nominatim/
   - le responsable de l'app doit avoir choisi ce service en connaissance de
     cause et pouvoir le couper ou en changer sans mise à jour : il est donc
     éteint tant que son adresse n'est pas dans Firestore (config/osm, champ
     lookup), et s'éteint en supprimant ce document ;
   - une demande par seconde au plus, seulement quand la personne ouvre une
     fiche, avec un résultat gardé ; jamais de recherche au fil de la frappe ni
     de demandes en série. */
import { fetchJSON } from './http.js';
import { osmLookup } from './keys.js';
import { safeUrl } from '../utils.js';

const PAUSE = 1100;
let next = 0;

/* « osmId » comme dans les fiches : N, W ou R suivi du numéro. Vide si le lieu
   n'a pas de site connu, null si le service est éteint. */
export async function fetchWebsite(osmId) {
  if (!(await osmLookup.ensure())) return null;
  const service = osmLookup.value;
  if (!/^https:\/\//.test(service)) return null;
  const wait = Math.max(0, next - Date.now());
  next = Date.now() + wait + PAUSE;
  if (wait) await new Promise((done) => setTimeout(done, wait));
  const qs = new URLSearchParams({ osm_ids: osmId, extratags: '1', format: 'jsonv2' });
  try {
    const [place] = await fetchJSON(`${service}?${qs}`);
    const tags = place?.extratags || {};
    return safeUrl((tags.website || tags['contact:website'] || '').split(';')[0]);
  } catch (err) {
    if ([403, 429, 509].includes(err.status)) osmLookup.refuse(service); // on n'insiste pas
    throw err;
  }
}
