/* Livres avec l'API Google Books. La clé (config/googlebooks) est celle qui
   sert déjà à Lecture, l'autre app du même projet. La couverture reste un lien
   vers l'image de Google Books : rien n'est copié. */
import { fetchJSON, ApiError } from './http.js';
import { booksKey } from './keys.js';
import { norm } from '../utils.js';

const API = 'https://www.googleapis.com/books/v1/volumes';
const FIELDS = 'items(id,volumeInfo(title,subtitle,authors,publishedDate,pageCount,categories,language,industryIdentifiers,imageLinks(thumbnail,smallThumbnail)))';

export const bookPage = (id) => 'https://books.google.com/books?hl=fr&id=' + encodeURIComponent(id);

/* Genre deviné depuis les catégories de Google (souvent en anglais). */
const GENRES = [
  [/comic|graphic novel|manga|bande.dessin/i, 'bd'],
  [/juvenile|young adult|children|jeunesse|enfant/i, 'jeunesse'],
  [/science.fiction|fantasy|fantastique/i, 'sf'],
  [/myster|detective|thriller|crime|polic/i, 'polar'],
  [/biograph|autobiograph|memoir/i, 'biographie'],
  [/self.help|personal growth|d[ée]veloppement personnel/i, 'dev-perso'],
  [/fiction|novel|roman|litt[ée]ra|poetry|po[ée]sie|drama/i, 'roman'],
  [/histor|philosoph|social|scien|business|econom|politic|psycholog|nature|technolog|computer|health|religio|art|music|law|education/i, 'essai']
];

function guessSubcat(categories = []) {
  const text = categories.join(' ');
  const hit = text && GENRES.find(([re]) => re.test(text));
  return hit ? hit[1] : null;
}

/* Image en https, sans l'effet « page cornée ». */
const cover = (links = {}) => (links.thumbnail || links.smallThumbnail || '').replace(/^http:/, 'https:').replace('&edge=curl', '');

const isbnOf = (ids = []) => (ids.find((x) => x.type === 'ISBN_13') || ids.find((x) => x.type === 'ISBN_10'))?.identifier || '';

/* Livres proposés pendant la saisie : 8 au plus, éditions françaises puis
   couvertures d'abord, un seul par titre et auteur. */
export async function searchBooks(q, { signal } = {}) {
  const key = booksKey.value;
  if (!key) throw new ApiError('auth');
  const params = new URLSearchParams({ q, maxResults: '20', printType: 'books', fields: FIELDS, key });
  let data;
  try {
    data = await fetchJSON(`${API}?${params}`, { signal });
  } catch (err) {
    // 400 : clé invalide ; 403 : site non autorisé, ou quota du jour atteint.
    throw err.status === 400 || err.status === 403 ? new ApiError('auth', err.status) : err;
  }
  const seen = new Set();
  return (data.items || [])
    .filter((it) => it.id && it.volumeInfo?.title)
    .map(({ id, volumeInfo: v }) => ({
      googleId: id,
      title: v.title,
      subtitle: v.subtitle || '',
      author: (v.authors || []).slice(0, 3).join(', '),
      year: String(v.publishedDate || '').slice(0, 4) || null,
      pages: v.pageCount > 0 ? v.pageCount : null,
      isbn: isbnOf(v.industryIdentifiers),
      coverUrl: cover(v.imageLinks),
      fr: v.language === 'fr',
      subcat: guessSubcat(v.categories)
    }))
    .sort((a, b) => b.fr - a.fr || Boolean(b.coverUrl) - Boolean(a.coverUrl))
    .filter((b) => {
      const k = norm(`${b.title}|${b.author}`);
      return !seen.has(k) && seen.add(k);
    })
    .slice(0, 8);
}
