/* Lien direct vers un film ou une série sur sa plateforme. Deux sources :
   - la page officielle indiquée par TMDB, quand elle est sur la plateforme ;
   - Wikidata, qui connaît les identifiants Netflix et Apple TV.
   Ailleurs, la fiche renvoie à la page « Où regarder » de TMDB (tmdb.js). */
import { fetchJSON } from './http.js';

const WIKIDATA = 'https://www.wikidata.org/w/api.php';
const WAIT = 4000; // un lien en plus ne doit pas retarder la fiche

/* Plateformes dont l'adresse d'un film est la même partout dans le monde.
   site : adresse reconnue ; movie et tv : propriété Wikidata et début du lien. */
const KNOWN = [
  { name: /^netflix/i, site: 'netflix.com', movie: ['P1874', 'https://www.netflix.com/title/'], tv: ['P1874', 'https://www.netflix.com/title/'] },
  { name: /^apple tv/i, site: 'tv.apple.com', movie: ['P9586', 'https://tv.apple.com/movie/'], tv: ['P9751', 'https://tv.apple.com/show/'] },
  { name: /^disney/i, site: 'disneyplus.com' },
  { name: /prime video/i, site: 'primevideo.com' },
  { name: /^canal/i, site: 'canalplus.com' },
  { name: /^crunchyroll/i, site: 'crunchyroll.com' },
  { name: /^arte/i, site: 'arte.tv' },
  { name: /^france ?tv/i, site: 'france.tv' },
  { name: /^mubi/i, site: 'mubi.com' }
];

/* « Crunchyroll Amazon Channel » se regarde dans Prime Video, pas sur Crunchyroll. */
const platform = (name) => (/ channel$/i.test(name) ? null : KNOWN.find((k) => k.name.test(name)));

/* Page officielle du film, si elle est bien sur cette plateforme (et n'est pas
   son accueil). Apple met le pays dans l'adresse. */
function officialPage(homepage, site) {
  let url;
  try { url = new URL(homepage); } catch { return ''; }
  if ((url.hostname !== site && !url.hostname.endsWith('.' + site)) || url.pathname.length < 2) return '';
  if (site === 'tv.apple.com') url.pathname = url.pathname.replace(/^\/[a-z]{2}\//, '/fr/');
  url.protocol = 'https:';
  return url.href;
}

async function wikidataId(entity, property, signal) {
  const qs = new URLSearchParams({ action: 'wbgetclaims', entity, property, format: 'json', origin: '*' });
  const data = await fetchJSON(`${WIKIDATA}?${qs}`, { signal, timeout: WAIT });
  const claims = (data.claims?.[property] || []).filter((c) => c.rank !== 'deprecated');
  const best = claims.find((c) => c.rank === 'preferred') || claims[0];
  const id = best?.mainsnak?.datavalue?.value;
  return typeof id === 'string' && /^[\w.-]+$/.test(id) ? id : null;
}

/* { 'Netflix': 'https://www.netflix.com/title/…' } pour les plateformes dont
   le lien est connu. Sans réseau ou sans réponse : ce qui a été trouvé. */
export async function directLinks(platforms, { type, homepage, wikidata, signal } = {}) {
  const entity = /^Q\d+$/.test(wikidata || '') ? wikidata : null;
  const found = await Promise.all(platforms.map(async (name) => {
    const known = platform(name);
    if (!known) return null;
    const page = officialPage(homepage, known.site);
    if (page) return [name, page];
    if (!entity || !known[type]) return null;
    const [property, start] = known[type];
    try {
      const id = await wikidataId(entity, property, signal);
      return id && [name, start + id];
    } catch { return null; }
  }));
  return Object.fromEntries(found.filter(Boolean));
}
