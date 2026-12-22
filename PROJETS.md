# À tester — projets en cours et en attente

Le projet 1 est lancé sur la bêta. Pour les autres, ne rien réaliser sans nouvelle demande.

## 1. Contacts, envois et conversations (validé, en cours sur la bêta)

Demandes : octobre 2026 (« Envoyer à… », Reçues et Envoyées, blocage), retour à la personne qui a recommandé, puis décembre 2026 (« comme si on s'ajoutait, comme sur Instagram », messagerie). Ce plan remplace les deux précédents.

**Décisions du 22 décembre 2026**

- Messages toujours rattachés à une reco : oui.
- Âge minimum : 15 ans, confirmé en activant les échanges.
- Site des lieux par Nominatim : reste éteint.
- Conformité de base (projet 2), nom et adresse de contact : au moment de l'app du Play Store, pas sur la bêta.

**Principe**

- On s'ajoute par pseudo exact ou par lien d'invitation (`#/ajouter/{pseudo}`), et l'autre accepte. Pas d'annuaire, pas de suggestions, pas d'abonnés : personne ne reçoit rien d'un inconnu.
- Une reco s'envoie à un ou plusieurs contacts, avec un mot (500 caractères au plus).
- Les messages sont toujours rattachés à une reco. Pas de discussion libre : c'est plus simple, et le service reste un carnet de recommandations plutôt qu'une messagerie.
- Quand on note une reco reçue, l'app propose de le dire à la personne : la note et le mot arrivent dans la même conversation (« Léna a vu ton film, 4 étoiles »).
- « Non merci » reste privé : l'expéditeur voit « Envoyée » ou « Dans sa liste », jamais un refus.
- Pastille en temps réel dans l'app. Sans serveur, pas de notification système : après un envoi, « Prévenir » ouvre la feuille de partage du téléphone.

**Données** (tout est nouveau, rien d'existant n'est modifié)

- `usernames/{pseudo en minuscules}` → `{ uid }` et `profiles/{uid}` → `{ pseudo }` : jamais l'e-mail.
- `apps/atester/links/{uid1_uid2}` → les deux comptes, leurs pseudos, qui a demandé, `pending` ou `accepted`, date. Supprimé quand on refuse, retire ou bloque.
- `apps/atester/shares/{id}` → les deux comptes, la fiche, le mot, « ajoutée ou non », la conversation (100 messages au plus), dates. Un seul document par envoi : une lecture suffit pour tout afficher.
- `apps/atester/reports/{id}` → signalement avec copie de la conversation, lisible seulement par les comptes listés dans `admins/atester` (à créer dans la console).
- Privé, déjà couvert par la règle actuelle, sous `users/{uid}/apps/atester` : champ `terms` (version des conditions acceptées), `blocks/{uid}`, `senderLinks/{uid}` → `{ personId }`, envois écartés, date de dernière consultation.
- Fiche envoyée : catégorie, sous-catégorie, titre, lien, détails publics (TMDB, lieu, livre, podcast) en JSON de 6 000 caractères au plus, revérifiés à la réception comme un import. Jamais : statut, note, avis, favori, « Ce qu'on m'en a dit », personnes, photos.
- Reco acceptée : fiche ordinaire, expéditeur dans « Recommandé par », mot dans « Ce qu'on m'en a dit ». Fiche, personne, rattachement et « ajoutée » dans un seul lot.
- Un index à créer dans la console (`shares` : `members`, puis `lastAt` décroissant) pour ne lire que les 30 dernières conversations.

**Règles proposées**

À ajouter après les règles actuelles de la console, recopiées à l'identique (elles couvrent aussi Lecture). Ne pas publier avant la mise en œuvre. Vérifiées sur l'émulateur : 157 contrôles avec trois comptes, un intrus, un ancien compte et un administrateur ; chaque condition retirée une à une fait échouer un contrôle, sauf trois doubles sécurités.

```
// ——— Échanges d'À tester ———
function signedIn() { return request.auth != null; }
function me() { return request.auth.uid; }
function sent() { return request.resource.data; }

// Conditions acceptées et âge confirmé, notés dans l'espace privé de chacun.
function agreed() {
  return get(/databases/$(database)/documents/users/$(me())/apps/atester).data.terms >= 1;
}
function pairId(a, b) { return a < b ? a + '_' + b : b + '_' + a; }
function linked(a, b) {
  return get(/databases/$(database)/documents/apps/atester/links/$(pairId(a, b))).data.state == 'accepted';
}
function blockedBy(who) {
  return exists(/databases/$(database)/documents/users/$(who)/apps/atester/blocks/$(me()));
}
function pseudoOf(uid) {
  return get(/databases/$(database)/documents/profiles/$(uid)).data.pseudo;
}

// Pseudos : un par compte, unique. Lisibles un par un, jamais en liste.
match /usernames/{name} {
  allow get: if signedIn();
  allow create: if signedIn()
    && sent().keys().hasOnly(['uid']) && sent().uid == me()
    && getAfter(/databases/$(database)/documents/profiles/$(me())).data.pseudo.lower() == name;
  allow delete: if signedIn() && resource.data.uid == me()
    && (!existsAfter(/databases/$(database)/documents/profiles/$(me()))
      || getAfter(/databases/$(database)/documents/profiles/$(me())).data.pseudo.lower() != name);
}
match /profiles/{uid} {
  function nameOk() {
    return sent().keys().hasOnly(['pseudo'])
      && sent().pseudo.matches('^[A-Za-z0-9._-]{3,20}$')
      && getAfter(/databases/$(database)/documents/usernames/$(sent().pseudo.lower())).data.uid == uid;
  }
  function freed() {
    return resource.data.pseudo.lower() == sent().pseudo.lower()
      || !existsAfter(/databases/$(database)/documents/usernames/$(resource.data.pseudo.lower()));
  }
  allow get: if signedIn();
  allow create: if signedIn() && me() == uid && agreed() && nameOk();
  allow update: if signedIn() && me() == uid && nameOk() && freed();
  allow delete: if signedIn() && me() == uid
    && !existsAfter(/databases/$(database)/documents/usernames/$(resource.data.pseudo.lower()));
}

match /apps/atester {

  // Contacts : une demande, puis l'accord de l'autre. Identifiant = les
  // deux comptes, triés : une seule demande possible par paire.
  match /links/{id} {
    function pair() { return sent().members; }
    allow read: if signedIn() && me() in resource.data.members;
    allow create: if signedIn() && agreed()
      && sent().keys().hasOnly(['members', 'by', 'state', 'pseudos', 'at'])
      && pair().size() == 2 && pair()[0] < pair()[1]
      && id == pair()[0] + '_' + pair()[1]
      && me() in pair() && sent().by == me()
      && sent().state == 'pending' && sent().at == request.time
      && sent().pseudos == [pseudoOf(pair()[0]), pseudoOf(pair()[1])]
      && !blockedBy(pair()[0] == me() ? pair()[1] : pair()[0]);
    allow update: if signedIn() && me() in resource.data.members && resource.data.by != me()
      && resource.data.state == 'pending' && sent().state == 'accepted' && agreed()
      && sent().diff(resource.data).affectedKeys().hasOnly(['state', 'at'])
      && sent().at == request.time;
    allow delete: if signedIn() && me() in resource.data.members;
  }

  // Une reco envoyée et la conversation qui la suit : un seul document.
  match /shares/{id} {
    function itemOk(i) {
      return i.keys().hasOnly(['category', 'sub', 'title', 'link', 'details'])
        && i.category in ['place', 'screen', 'podcast', 'book']
        && i.title is string && i.title.size() > 0 && i.title.size() <= 200
        && i.sub is string && i.sub.size() <= 60
        && i.link is string && i.link.size() <= 2000
        && i.details is string && i.details.size() <= 6000;
    }
    function touched() { return sent().lastBy == me() && sent().lastAt == request.time; }
    // Un message de plus, signé, à la suite des autres qui ne changent pas.
    function oneMore() {
      let before = resource.data.thread;
      let after = sent().thread;
      let last = after[after.size() - 1];
      return after.size() == before.size() + 1 && after.size() <= 100
        && (before.size() == 0 || after[0:before.size()] == before)
        && last.keys().hasOnly(['by', 'text', 'rating', 'at']) && last.by == me()
        && last.text is string && last.text.size() <= 500
        && last.rating is int && last.rating >= 0 && last.rating <= 5
        && (last.text.size() > 0 || last.rating > 0)
        && last.at is timestamp;
    }
    allow read: if signedIn() && me() in resource.data.members;
    allow create: if signedIn() && agreed()
      && sent().keys().hasOnly(['members', 'item', 'text', 'added', 'thread', 'at', 'lastAt', 'lastBy'])
      && sent().members.size() == 2 && sent().members[0] == me()
      && linked(me(), sent().members[1])
      && itemOk(sent().item)
      && sent().text is string && sent().text.size() <= 500
      && sent().added == false && sent().thread == []
      && sent().at == request.time && touched();
    // Le destinataire l'ajoute à sa liste.
    allow update: if signedIn() && me() == resource.data.members[1]
      && sent().diff(resource.data).affectedKeys().hasOnly(['added']) && sent().added == true;
    // L'un des deux répond, tant qu'ils sont en contact.
    allow update: if signedIn() && me() in resource.data.members
      && linked(resource.data.members[0], resource.data.members[1])
      && sent().diff(resource.data).affectedKeys().hasOnly(['thread', 'lastAt', 'lastBy'])
      && touched() && oneMore();
    allow delete: if signedIn() && me() in resource.data.members;
  }

  // Signalements : écrits par tous, lus par le seul responsable.
  match /reports/{id} {
    function admin() {
      return signedIn() && me() in get(/databases/$(database)/documents/admins/atester).data.uids;
    }
    allow create: if signedIn()
      && sent().keys().hasOnly(['by', 'about', 'share', 'reason', 'text', 'copy', 'at'])
      && sent().by == me() && sent().about is string && sent().about != me()
      && sent().share is string && sent().share.size() <= 60
      && sent().reason in ['illicite', 'harcelement', 'indesirable', 'autre']
      && sent().text is string && sent().text.size() <= 500
      && sent().copy is string && sent().copy.size() <= 60000
      && sent().at == request.time;
    allow read, delete: if admin();
  }
}
```

**Interface** : Personnes gagne la boîte Échanges (pastille), « Ajouter un contact » et les demandes reçues ; « Envoyer à… » sur chaque fiche ; Échanges avec Reçues et Envoyées ; conversation avec, dans le menu, « Signaler », « Bloquer », « Supprimer la conversation » ; Réglages › Partage (pseudo, comptes bloqués). Écriture seulement en ligne.

**Bêta**

- La bêta (`atester-beta`) utilise le même projet Firebase (`athos-apps`) et la même appli web que la version publiée : tout doit être additif.
- Même domaine que la version publiée. Dans un même navigateur (Android, onglets Safari ou Chrome ; pas entre deux apps de l'écran d'accueil sur iPhone), les deux versions partagent la session Firebase, le cache Firestore, le stockage local et les caches des service workers. Chaque activation de service worker efface les caches `a-tester-*` de l'autre. Correctif prévu, actif seulement sous `/atester-beta/` : instance Firebase nommée, préfixe de stockage local et de caches propre à la bêta, nettoyage limité à ses propres caches, import de l'ancien stockage 1.x désactivé. La version publiée garde ses noms actuels.
- Les versions publiées réécrivent des documents entiers (import, fusion de personnes) : aucun champ nouveau sur les fiches ni les personnes.

**Étapes**

1. Sur la bêta : âge confirmé, pseudo, contacts, blocage.
2. Sur la bêta : envoi, Reçues et Envoyées, ajout à sa liste, signalement.
3. Sur la bêta : réponses, note renvoyée, pastille.
4. Essai avec trois comptes, puis publication.

**Avant de publier les règles** : demander le fichier actuel de la console et n'y ajouter que les nouvelles. Pseudo sans accents (a à z, chiffres, point, tiret, tiret bas).

## 2. Conformité de base

Reportée à l'app du Play Store (décision du 22 décembre 2026).

- Page Confidentialité (elle doit nommer le responsable des données), conditions d'utilisation et mentions légales, accessibles depuis la connexion et les Réglages, avec une adresse de contact (exception à prévoir dans `sw.js`, qui répond `index.html` à toute navigation).
- Suppression dans l'app, avec le mot de passe : les données d'À tester seulement, ou le compte entier (partagé avec Lecture).
- Âge minimum confirmé à l'inscription, mot de passe plus solide (8 caractères de trois sortes au moins).
- Badge officiel d'Apple à côté des pochettes de podcasts.
- Hors code : registre des traitements (modèle simple de la CNIL), comptes inactifs depuis deux ans (prévenir, puis supprimer), fuite de données à signaler sous 72 heures.
- À fournir à ce moment-là : nom et adresse de contact. Âge minimum : 15 ans.

## 3. Avant une publication sur les stores

- Nom de domaine propre (la vérification Android se fait à la racine du domaine), emballage Android (Trusted Web Activity), puis iPhone.
- Google Play : 12 testeurs pendant 14 jours, formulaire Sécurité des données, lien web de suppression du compte, catégorie « Style de vie » plutôt que « Social ».
- App Store : l'app doit apporter plus que le site (notifications, partage, widget), sinon refus probable ; compte de démonstration.
- Remplacer le serveur public de Photon, réservé aux recherches très occasionnelles.
- Synchronisation par différences : aujourd'hui chaque ouverture relit toutes les fiches (forfait gratuit : 50 000 lectures par jour, Lecture comprise).
