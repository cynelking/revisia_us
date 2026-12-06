# RévisIA 3.0

Plateforme de révision avec Next.js, Supabase et Google Gemini (Google AI Studio).

## Installation
```bash
npm install
cp .env.example .env.local   # puis renseigner les clés
npm run dev
```
Prérequis : Node 20.9+, un projet Supabase, une clé Google AI Studio et l'identifiant exact d'un modèle Flash/Flash-Lite disponible en gratuit. Ne jamais préfixer `GEMINI_API_KEY` par `NEXT_PUBLIC_`.

Base de données : exécuter `supabase/schema.sql`, puis `supabase/v2.1.sql` (révision espacée) et `supabase/admin.sql` (console admin). Aucune nouvelle migration en 3.0.

## Architecture : 5 destinations
| Destination | Adresse | Contenu |
|---|---|---|
| Accueil | `/` | reprendre un cours, importer, mes cours |
| Réviser | `/review` | cartes à revoir, quiz, tests, progression (seule page de progression) |
| Organiser | `/organize` | notes, devoirs, planning, minuteur |
| Offres | `/pricing` | Gratuit, Premium, Établissement + détail des fonctionnalités |
| Compte | `/profile` | profil, préférences, sécurité, offre |

`/workspace` et `/features` redirigent vers `/organize` et `/pricing`.

Navigation : barre latérale (ordinateur) ou onglets du bas (mobile), une seule rendue à la fois. Dans un cours, le plan du cours remplace la barre latérale ; les onglets du cours n'existent que sur mobile. L'en-tête de page ne porte que les actions du contexte (export, Passer à Premium).

## Vocabulaire
Gratuit (jamais « Freemium »). Cours. **Quiz** : entraînement avec correction immédiate. **Test** : examen chronométré. **QCM** : seulement un type de question.

## Professeur IA (un seul)
Bouton flottant sur toutes les pages. Dans un cours : répond à partir du cours ; ailleurs : en général. Deux modes :
- **Question** : conversation (saisie vocale si le navigateur la gère).
- **Exercice** : énoncé écrit et/ou photo, tentative facultative. Mode *Guidé* (un indice à la fois, détail et réponse à la demande) ou *Solution complète*. Route `/api/exercise`.

## Offres et quotas
Tout est dans `lib/plans.js` : formules, prix, droits (`allows`), quotas d'import et d'IA, journal d'usage. Les routes API et les pages l'utilisent ; aucune règle n'est dupliquée.
- Gratuit : 2 imports/mois, résumé, mini-questionnaires, questions-réponses, flashcards, révision espacée, organisation.
- Premium (1 000 FCFA / 30 j) : 100 imports/mois, quiz, tests, professeur IA, résolution d'exercice, export.
- Établissement (3 500 FCFA / 30 j) : Premium + outils de classe (en développement).
- Les achats à l'unité (200 FCFA) ne sont plus vendus. Les droits déjà achetés (QCM, professeur IA) restent honorés.

Variables : `FREE_MONTHLY_LIMIT`, `PREMIUM_MONTHLY_LIMIT`, `PREMIUM_AI_MONTHLY_LIMIT`, `MAX_UPLOAD_MB`, `ALPHAPAY_SECRET_KEY`, `ALPHAPAY_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`.

## Design
Un seul fichier : `app/globals.css` (jetons clair/sombre, base, mise en page, navigation, composants, écrans). Icônes : `components/Icon.js`. Pas de couleur en dur ni de style écrit dans le code (hors `themeColor` du manifeste).

## Contrôles
```bash
npm run lint
npm run build
```

## Limites
Paiements Mobile Money via AlphaPay (webhook signé obligatoire). Portail établissement, groupes, applications natives : non livrés. Le palier gratuit Gemini peut permettre à Google d'utiliser les contenus envoyés : ne pas importer de cours confidentiels.
