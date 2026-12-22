/* Films et séries avec TMDB (API v3). La clé (config/tmdb, voir keys.js) peut
   être une « clé d'API » v3 ou un « jeton d'accès en lecture » v4. */
import { fetchJSON, ApiError } from './http.js';
import { tmdbKey } from './keys.js';
import { directLinks } from './platforms.js';

const API = 'https://api.themoviedb.org/3';
export const IMG = 'https://image.tmdb.org/t/p/';

const isBearer = (k) => k.startsWith('eyJ') && k.length > 60;

async function call(path, params = {}, { signal } = {}) {
  const used = tmdbKey.value;
  if (!used) throw new ApiError('auth');
  const qs = new URLSearchParams(params);
  const headers = { Accept: 'application/json' };
  if (isBearer(used)) headers.Authorization = `Bearer ${used}`;
  else qs.set('api_key', used);
  try {
    return await fetchJSON(`${API}${path}?${qs}`, { signal, headers });
  } catch (err) {
    if (err.kind === 'auth') tmdbKey.refuse(used);
    throw err;
  }
}

export const posterUrl = (path, size = 'w342') => (path ? `${IMG}${size}${path}` : '');

export async function searchTitles(q, { signal } = {}) {
  const data = await call('/search/multi', { query: q, language: 'fr-FR', include_adult: 'false' }, { signal });
  return (data.results || [])
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .slice(0, 8)
    .map((r) => ({
      tmdbId: r.id,
      tmdbType: r.media_type,
      title: r.title || r.name || '',
      originalTitle: r.original_title || r.original_name || '',
      year: (r.release_date || r.first_air_date || '').slice(0, 4) || null,
      posterPath: r.poster_path || null,
      overview: r.overview || '',
      genreIds: r.genre_ids || [],
      subcat: (r.genre_ids || []).includes(99) ? 'documentaire' : (r.media_type === 'tv' ? 'serie' : 'film')
    }));
}

/* Reporte dans les détails d'une fiche ce que TMDB vient de donner. */
export const mergeDetails = (details, d) => Object.assign(details, {
  genres: d.genres.length ? d.genres : details.genres,
  platforms: d.platforms,
  free: d.free,
  links: d.links,
  checkedAt: d.checkedAt,
  seasons: d.seasons,
  year: d.year || details.year,
  overview: d.overview || details.overview,
  posterPath: d.posterPath || details.posterPath
});

/* Page TMDB « Où regarder » en France : TMDB n'a pas le droit de donner les
   liens de JustWatch dans son API, mais cette page mène au film sur chaque
   plateforme. */
export const watchPage = (d) => `https://www.themoviedb.org/${d.tmdbType}/${d.tmdbId}/watch?locale=FR`;

/* « Netflix Standard with Ads » et « Netflix » sont la même plateforme. */
const platformNames = (list) => [...new Set(list.map((p) => p.provider_name.replace(/( standard| basic)? with ads$/i, '')))];

/* Détails à l'enregistrement : titre français, année, genres, synopsis,
   saisons et plateformes en France (source JustWatch) : celles par abonnement,
   puis les gratuites, avec ou sans publicité. Lien direct quand il est connu. */
export async function fetchDetails(type, id, { signal } = {}) {
  const d = await call(`/${type}/${id}`, { language: 'fr-FR', append_to_response: 'watch/providers,external_ids' }, { signal });
  const fr = d['watch/providers']?.results?.FR || {};
  const paid = platformNames(fr.flatrate || []);
  const free = platformNames([...(fr.free || []), ...(fr.ads || [])]).filter((name) => !paid.includes(name));
  const platforms = [...paid, ...free];
  return {
    title: d.title || d.name || '',
    year: (d.release_date || d.first_air_date || '').slice(0, 4) || null,
    genres: (d.genres || []).map((g) => g.name),
    overview: d.overview || '',
    seasons: type === 'tv' ? (d.number_of_seasons ?? null) : null,
    posterPath: d.poster_path || null,
    platforms,
    free,
    links: await directLinks(platforms, { type, homepage: d.homepage, wikidata: d.external_ids?.wikidata_id, signal }),
    checkedAt: new Date().toISOString(),
    documentary: (d.genres || []).some((g) => g.id === 99)
  };
}
