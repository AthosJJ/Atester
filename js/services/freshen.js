/* Tient les fiches à jour sans rien demander :
   - films et séries : plateformes, liens et textes TMDB. Un titre à voir est
     revérifié après 30 jours ; les autres après 150, car TMDB limite la
     conservation de ses données à six mois ; ceux d'avant la 2.2.3, une fois,
     pour leurs plateformes gratuites ;
   - lieux : site web, une fois, puis tous les 150 jours, si ce service est
     activé (osm.js).
   Ces mises à jour ne comptent pas comme une modification de la fiche. */
import { fetchDetails, mergeDetails } from './tmdb.js';
import { fetchWebsite } from './osm.js';
import { tmdbKey } from './keys.js';
import { allRecos, getReco, updateReco } from '../store/recommendations.js';
import { emit } from '../store/events.js';

const PER_LAUNCH = 8;

const daysSince = (iso) => (iso ? (Date.now() - new Date(iso)) / 864e5 : Infinity);
const isFilm = (r) => r.category === 'screen' && r.details.tmdbId;
const isStale = (r) => (isFilm(r) && !r.details.free)
  || daysSince(r.details.checkedAt) > (r.category === 'screen' && r.status === 'todo' ? 30 : 150);
const isKnownPlace = (r) => r.category === 'place' && /^[NWR]\d+$/.test(r.details.osmId || '');

/* La fiche a pu changer ou disparaître pendant l'appel : on repart de son état
   actuel. */
export async function refreshFilm(r, opts = {}) {
  const { tmdbType, tmdbId } = r.details;
  const d = await fetchDetails(tmdbType, tmdbId);
  const cur = getReco(r.id);
  if (cur?.details.tmdbId !== tmdbId) return r;
  return updateReco(r.id, { details: mergeDetails({ ...cur.details }, d) }, { touch: false, ...opts });
}

async function refreshSite(r) {
  const website = await fetchWebsite(r.details.osmId);
  if (website === null) return;
  if (getReco(r.id)?.details.osmId !== r.details.osmId) return;
  await updateReco(r.id, { details: { website, checkedAt: new Date().toISOString() } }, { touch: false });
}

/* À l'ouverture d'une fiche. En cas d'échec, on réessaiera la fois suivante. */
export async function freshen(r) {
  if (!r || !navigator.onLine || !isStale(r)) return;
  try {
    if (isFilm(r) && await tmdbKey.ensure()) await refreshFilm(r);
    else if (isKnownPlace(r)) await refreshSite(r);
  } catch { /* la fiche reste comme elle est */ }
}

/* Au lancement : quelques films, les titres à voir d'abord, l'un après l'autre. */
export async function freshenFilms() {
  const late = allRecos().filter((r) => isFilm(r) && isStale(r))
    .sort((a, b) => (b.status === 'todo') - (a.status === 'todo') || String(a.details.checkedAt).localeCompare(String(b.details.checkedAt)))
    .slice(0, PER_LAUNCH);
  if (!late.length || !navigator.onLine || !(await tmdbKey.ensure())) return;
  const ids = [];
  for (const r of late) {
    try {
      await refreshFilm(r, { silent: true });
      ids.push(r.id);
    } catch (err) {
      if (err.status !== 404) break; // réseau ou quota : on reprendra au prochain lancement
      await updateReco(r.id, { details: { checkedAt: new Date().toISOString() } }, { silent: true, touch: false });
    }
  }
  if (ids.length) emit('change', { type: 'update', ids });
}
