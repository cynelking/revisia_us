# RévisIA 2.0.3

Plateforme web d'apprentissage et de révision avec Next.js, Supabase et Google Gemini (Google AI Studio).

## Prérequis
- Node.js 20.9 ou supérieur (Node 22 LTS recommandé pour l'environnement de production).
- Projet Supabase.
- Clé Google AI Studio et identifiant exact d'un modèle Flash/Flash-Lite disponible en gratuit dans le compte.

## Installation (Windows / Git Bash)
```bash
npm install
cp .env.example .env.local
```
Renseigner `.env.local` :
```env
NEXT_PUBLIC_SUPABASE_URL=https://TON_PROJET.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=TA_CLE_ANON
GEMINI_API_KEY=TA_CLE_AI_STUDIO
GEMINI_MODEL=gemini-3.5-flash-lite
FREE_MONTHLY_LIMIT=2
PREMIUM_MONTHLY_LIMIT=100
PREMIUM_AI_MONTHLY_LIMIT=100
MAX_UPLOAD_MB=45
NEXT_PUBLIC_MAX_UPLOAD_MB=45
```
Ne jamais préfixer `GEMINI_API_KEY` par `NEXT_PUBLIC_` et ne jamais la committer.

## Base de données
Dans Supabase > SQL Editor, exécuter `supabase/schema.sql` sur une base de test d'abord. Le script crée les tables et politiques RLS nécessaires aux modules présents et aux fondations des modules avancés. Vérifier les politiques dans le tableau de bord Supabase avant ouverture au public.

## Démarrer
```bash
npm run dev
```
Puis ouvrir http://localhost:3000.

## Pages
- `/` : authentification, import de cours et bibliothèque.
- `/course/[id]` : supports générés (cours expliqué en entier, questions, flashcards, quiz et évaluation).
- `/workspace` : notes, objectifs, séances, minuteur, statistiques et professeur IA Premium.
- `/features` : catalogue des 70 fonctionnalités avec répartition des offres.
- `/pricing` : offres Freemium, Premium et Établissement.

## Contrôles
```bash
node --check app/api/generate/route.js
node --check app/api/grade/route.js
node --check app/api/tutor/route.js
npm run build
```

## Limites importantes
Le catalogue comprend 70 fonctionnalités cibles, mais certaines sont encore planifiées. Voir `docs/ROADMAP-2.0.md` pour l'état précis. Les paiements Mobile Money, le portail établissement complet, la messagerie/forum, les applications natives et les workflows avancés ne sont pas livrés dans cette archive. La PWA n'est pas une application Android/iOS publiée sur les stores.

Le palier gratuit Gemini peut permettre à Google d'utiliser les contenus soumis pour améliorer ses produits selon ses conditions applicables. Ne pas envoyer de documents confidentiels ou de données personnelles sensibles. Les quotas RévisIA sont des plafonds applicatifs et ne garantissent pas les quotas Google.


## Profil et paramètres (2.0.2)

Une page `/profile` permet à chaque utilisateur connecté de modifier son profil (nom, téléphone, établissement, niveau et présentation), ses préférences (langue, thème, objectif hebdomadaire, heure de rappel), ses notifications, ses options de confidentialité et d’accessibilité. Elle permet également de changer le mot de passe, de fermer la session et d’exporter les principales données du compte au format JSON.

**Migration requise :** après déploiement de cette version, exécutez à nouveau le fichier `supabase/schema.sql` dans Supabase SQL Editor. La migration ajoute les colonnes de préférences et une politique RLS d’édition du profil. Les droits SQL d’édition sont limités aux colonnes de profil : l’utilisateur ne peut pas modifier son offre `plan` ni son `subscription_status`.

Certaines préférences sont enregistrées mais ne pilotent pas encore un service côté serveur : rappels e-mail/push, visibilité publique du profil, effets sonores et suivi automatique de l’objectif hebdomadaire. L’export est un fichier JSON local ; la suppression de compte reste volontairement désactivée tant qu’un processus serveur sécurisé de suppression et de purge n’est pas en place.

## Tarification et paiements AlphaPay

La politique commerciale est décrite dans `docs/ALPHAPAY-INTEGRATION.md` : Gratuit (2 imports/mois, pas de QCM, export à 200 FCFA), Premium (1 000 FCFA/30 jours), Établissement (3 500 FCFA/30 jours) et activation à la carte (200 FCFA par fonctionnalité). Configurez `ALPHAPAY_SECRET_KEY`, `ALPHAPAY_WEBHOOK_SECRET` et `SUPABASE_SERVICE_ROLE_KEY` dans `.env.local`, puis exécutez le schéma `supabase/schema.sql`. Le webhook AlphaPay doit pointer vers `/api/payments/webhook`.


## Administration et mobile (2.0.4)
1. Supabase > SQL Editor : exécuter `supabase/admin.sql`, puis décommenter et lancer la requête « Premier administrateur » avec ton e-mail.
2. La console est sur `/admin` (aperçu chiffré, utilisateurs avec changement d'offre, tickets). Elle passe uniquement par des fonctions SQL qui vérifient `is_admin`.
3. Validation par e-mail : Supabase > Authentication > Sign In / Providers > Email > désactiver « Confirm email ».
4. Sous 850 px, une barre d'onglets façon application s'affiche ; la PWA propose son installation (Android/Chrome) ou une aide (iPhone).


## 2.1 : révision, professeur lié au cours, refonte mobile
1. Supabase > SQL Editor : exécuter `supabase/v2.1.sql` (répétition espacée, historique, cache d'import).
2. `/review` : cartes à revoir (SM-2), série de jours, objectif quotidien, progression par cours issue des quiz et tests.
3. Onglet « Professeur IA » dans chaque cours : réponses ancrées dans le cours (mêmes règles d'accès que le professeur IA).
4. Un fichier déjà importé n'est plus ré-analysé : le cours existant est rouvert, sans quota ni appel IA.


## 2.2 : parcours en parties
- Le résumé s'affiche en parties numérotées ; chaque partie est suivie d'un mini-questionnaire (QCM + question ouverte, avec réponses).
- Les questionnaires sont générés une seule fois à la première ouverture du résumé (1 appel Gemini), puis enregistrés dans le cours (`content.section_checks`). Les anciens cours sont compatibles. Aucune migration SQL.
- Bouton « Professeur IA » flottant en bas à gauche, avec saisie vocale (micro) si le navigateur la gère.


## 2.3 : navigation latérale
- Ordinateur : barre latérale violette (Accueil, Réviser, Mon espace, Offres, Paramètres, carte utilisateur avec déconnexion, repli du menu). Mobile : barre d'onglets flottante.
- Pages de cours : le plan du cours remplace la barre latérale (parties du résumé validées au fil des questionnaires, puis Questions-réponses, Flashcards, Professeur IA, Quiz, Test).
- Bouton « Demander au prof IA » en bas à droite. Palette et cartes inspirées de Kira.


## 2.4 : harmonisation
- 5 destinations : Accueil, Réviser, Organiser (ex-Mon espace), Offres (offres + catalogue + achats à l'unité), Compte. Anciennes adresses redirigées (/workspace, /features).
- Un seul professeur IA (bouton flottant, ancré dans le cours quand on est dans un cours). Une seule progression (page Réviser).
- Vocabulaire : « Gratuit », « Cours », « Quiz » (correction immédiate), « Test » (chronométré).
- Design system unique blanc + bleu (un seul jeu de variables), jeu d'icônes unique (components/Icon.js).
- Règles de plan et de quota communes : lib/access.js.


## Version 2.6 — communauté, progression, outils d’étude

Migration à exécuter dans Supabase > SQL Editor (après schema.sql, admin.sql, v2.1.sql) : `supabase/v2.5.sql`.

- **Groupes d’étude** : création, code d’invitation, discussion, membres (`/community`, `/groups/[id]`).
- **Partage de cours** : lien (`/shared/[code]`, révocable) ou dans un groupe ; l’import copie le cours dans la bibliothèque.
- **Salles en direct** : l’animateur pilote les flashcards, présence et votes « Je savais / À revoir » en temps réel (Supabase Realtime, aucun réglage de réplication requis).
- **Progression** : XP, niveaux, série quotidienne, badges, défis hebdomadaires, classement entre amis (demande + acceptation).
- **Hors ligne** : bouton « Hors ligne » sur chaque cours (IndexedDB) ; liste sur l’accueil.
- **Audio** : lecture du cours et des réponses du tuteur (synthèse vocale du navigateur), dictée existante.
- **Tuteur pas à pas** : case « Explication étape par étape ».
- **Plan de révision automatique** et **correction de rédaction** : onglets « Plan auto » et « Rédaction » dans Organiser.

Limites connues : les salles en direct reposent sur un code à 6 caractères (pas de canal privé) ; la synthèse vocale dépend des voix installées sur l’appareil.

## Version 2 — espace des nouvelles fonctionnalités

La route `/v2` regroupe les options 12 à 52 demandées : apprentissage, gamification, communauté, IA avancée, organisation, confort et monétisation. Elle est accessible depuis la navigation principale.

Les prototypes interactifs disponibles dans cette archive comprennent notamment les flashcards locales avec répétition, lecture vocale du texte, extraction en trois longueurs, dictée vocale selon le navigateur, roue quotidienne, points locaux, liste de tâches, minuteur Pomodoro, calculateur de moyenne pondérée, mode sombre, économie d'effets visuels et impression.

**Important :** les ligues et récompenses de `/v2` sont un prototype local (stockage du navigateur), pas un classement multi-utilisateur ni un crédit monétaire. Le duel en direct, les rappels WhatsApp/SMS, le traducteur Ewe/Mina/Kabye, la mémoire pédagogique IA, les anciens sujets officiels, les petites annonces, le mentorat, les événements, les paiements/parrainages et les abonnements écoles nécessitent encore des services serveur, des contenus vérifiés ou des intégrations externes. Les options sont affichées dans le catalogue avec leur état réel pour éviter de les présenter comme déjà opérationnelles.

## RévisIA 2.7 — annonces et disponibilité IA

- **IA résiliente :** bascule automatique entre plusieurs modèles Gemini texte en cas de surcharge temporaire, avec temporisation et nouvelle tentative limitée. Voir `docs/GEMINI-FREE-TIER.md`.
- **Annonces globales :** exécuter le fichier `supabase/admin.sql` mis à jour dans Supabase SQL Editor. L'administrateur peut ensuite publier et gérer des annonces depuis Administration → Annonces ; les annonces actives s'affichent pour les utilisateurs connectés.
- **Modèles de secours :** `GEMINI_MODEL` et `GEMINI_FALLBACK_MODELS` dans `.env.local`. Les quotas gratuits ne sont pas mutualisés et ne garantissent pas une disponibilité continue.

## Cours expliqué (remplace le résumé simplifié)

- L'import ne produit plus un résumé court : l'IA explique **tous** les contenus du document, partie par partie (définitions, formules, exemples, démonstrations), dans le champ `content.summary` (marqué `summary_mode: "detailed"`).
- Deux appels Gemini en parallèle à l'import : le cours expliqué (jusqu'à 60 000 tokens de sortie) et les outils de révision (Q/R, flashcards, questions).
- `lib/gemini.js` accepte `attemptMs` (délai par tentative) et respecte une échéance globale `timeoutMs`.
- Le Professeur IA, le solveur d'exercices et les mini-questionnaires lisent désormais un contexte plus long (40 000 / 20 000 / 80 000 caractères).
- Un fichier déjà importé est reconnu par son empreinte : pour obtenir la nouvelle version d'un ancien cours, supprimez-le puis réimportez le fichier.

## Design sobre (2.9)

- Palette neutre et un seul bleu (`#2563eb`), une seule police (pile système, plus de chargement Google Fonts), coins de 8 à 12 px, aucun dégradé, ombres quasi nulles, pas d'animation de survol.
- Tout le nouveau style est dans la dernière section de `app/globals.css` (« design sobre et professionnel ») ; elle remplace les couches précédentes sans les supprimer.
- Navigation ramenée à 5 destinations (Accueil, Réviser, Organiser, Communauté, Offres) ; la page `/v2` existe toujours mais n'est plus dans le menu.
- Barre d'onglets mobile fixe et plate.

## Version 3.0 — Parrainage et design premium

### Parrainage
- Chaque compte a un **code** et un **lien** (`/?ref=CODE`) visibles dans l'onglet **Parrainage** (barre latérale ; sur mobile : Compte > Parrainage, ou la page Offres).
- Quand un ami s'inscrit avec ce lien, il devient **filleul** (le code est mémorisé 30 jours, jusqu'à l'inscription).
- Le parrain gagne **25 % de chaque paiement confirmé** de son filleul (abonnement, options, exports), pendant **3 mois à partir du premier paiement du filleul**. La commission est calculée par un déclencheur SQL au moment où la commande passe à « paid » : aucun changement dans le webhook AlphaPay, et un paiement ne peut pas être compté deux fois.
- Le parrain demande un **retrait par mobile money** dès 1 000 FCFA ; l'équipe traite les demandes dans **Administration > Parrainage : gérer les retraits** (marquer payé ou refuser, ce qui remet les gains à disposition). Le versement lui-même est fait manuellement par vous.
- **Installation :** exécutez `supabase/v3.0-parrainage.sql` dans Supabase > SQL Editor (une seule fois). Les comptes existants reçoivent un code automatiquement.
- Les valeurs (25 %, 3 mois, 1 000 FCFA) sont dans `lib/referral.js` et dans le fichier SQL : modifiez-les aux deux endroits.

### Design premium
- Nouvelle couche de style en fin de `app/globals.css` (« design premium et moderne ») : dégradé indigo-violet, ombres douces, verre dépoli, barre latérale sombre sur ordinateur, barre d'onglets flottante sur mobile, mode sombre profond.
- Polices **Inter** et **Plus Jakarta Sans** chargées avec `next/font` (téléchargées au build, hébergées avec l'application : aucune requête vers Google au moment de la visite).

