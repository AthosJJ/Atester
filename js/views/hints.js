/* Astuce affichée une fois au-dessus des listes : le balayage des cartes. */
import { icon } from '../components/icons.js';
import { lsGet, lsSet } from '../utils.js';

/* « done » : libellé du statut terminé pour ce que montre la liste (« Testé », « Lu »…). */
export function swipeHint(done) {
  if (lsGet('hint:swipe')) return '';
  return `<p class="list-hint" data-hint="swipe">${icon('move-horizontal', { size: 16 })}
    <span>Glisse une carte : à gauche « ${done.toLowerCase()} », à droite favori</span>
    <button type="button" class="x" data-act="hide-hint" aria-label="Masquer l’astuce">${icon('x', { size: 14 })}</button></p>`;
}

export function hideSwipeHint() {
  lsSet('hint:swipe', true);
  document.querySelectorAll('[data-hint="swipe"]').forEach((el) => el.remove());
}
