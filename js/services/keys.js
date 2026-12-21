/* Clés d'API : ni dans le code ni dans l'app. Une fois la personne connectée,
   chacune est lue dans un document Firestore (config/<nom>, champ apiKey),
   lisible par tout compte connecté, jamais modifiable depuis l'app, et gardée
   en mémoire. Même principe pour config/osm (champ lookup) : l'adresse du
   service qui connaît le site des lieux, voir osm.js. */
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
import { db } from './firebase.js';
import { emit } from '../store/events.js';

export class ConfigKey {
  #loading = null;
  #asked = false;

  constructor(name, what, field = 'apiKey') {
    this.name = name;
    this.what = what;     // « de films », « de livres » : pour les messages
    this.field = field;
    this.value = '';
    this.status = null;   // 'ok' | 'missing' | 'invalid' | null (pas encore lue)
    window.addEventListener('online', () => { if (this.#asked && !this.value) this.load(); });
  }

  #set(status) {
    if (this.status === status) return;
    this.status = status;
    emit('meta', this.name);
  }

  /* Sans réseau, la lecture sera retentée au retour en ligne. */
  load() {
    this.#asked = true;
    this.#loading ||= getDoc(doc(db, 'config', this.name))
      .then((snap) => {
        this.value = snap.exists() ? String(snap.data()[this.field] || '').trim() : '';
        this.#set(this.value ? 'ok' : 'missing');
      })
      .catch((err) => { console.warn(`[${this.name}] clé non lue`, err?.code || err); })
      .finally(() => { this.#loading = null; });
    return this.#loading;
  }

  get usable() { return Boolean(this.value) && this.status === 'ok'; }

  /* Juste après la connexion, la clé peut être encore en route. */
  async ensure() {
    if (this.status === null) await this.load();
    return this.usable;
  }

  /* Le service a refusé cette clé (pas une autre, lue entre-temps). */
  refuse(used) { if (used === this.value) this.#set('invalid'); }

  message() {
    if (this.status === 'invalid') return `Recherche ${this.what} indisponible : clé refusée.`;
    if (this.status === 'missing') return `Recherche ${this.what} pas encore disponible.`;
    return `Recherche ${this.what} indisponible pour l’instant.`;
  }
}

export const tmdbKey = new ConfigKey('tmdb', 'de films');
export const booksKey = new ConfigKey('googlebooks', 'de livres');
export const osmLookup = new ConfigKey('osm', 'de sites', 'lookup');
