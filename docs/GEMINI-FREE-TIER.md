# Configuration Google Gemini — palier gratuit

RévisIA utilise l'API Gemini via l'API REST `generateContent` afin de ne pas ajouter de dépendance SDK et de garder le fournisseur configurable.

## Variables

- `GEMINI_API_KEY` : clé créée dans Google AI Studio.
- `GEMINI_MODEL` : identifiant exact d'un modèle Flash ou Flash-Lite marqué « Free of charge » dans le compte AI Studio utilisé.

Par défaut, l'app utilise `gemini-3.5-flash-lite` (palier gratuit à la date de rédaction). Les identifiants `gemini-1.x` et `gemini-2.x` sont retirés et automatiquement remplacés. Les modèles évoluent : vérifiez l'identifiant dans AI Studio.

Les paramètres d'échantillonnage (`temperature`, `top_p`, `top_k`) sont dépréciés et ne sont plus envoyés.

## Types de fichiers

- PDF : contenu envoyé à Gemini sous forme `inline_data` avec `mime_type: application/pdf`.
- Images JPEG, PNG, GIF et WEBP : envoyées en multimodal `inline_data`.
- DOCX : texte extrait par Mammoth puis envoyé comme texte.
- PPTX : texte extrait des diapositives avec JSZip puis envoyé comme texte.

Les PDF et images bénéficient de l'analyse multimodale native de Gemini. Les tableaux complexes, formules manuscrites, scans de mauvaise qualité et mises en page peuvent toutefois être mal interprétés.

## Quotas

Les limites de génération de RévisIA sont configurées séparément des quotas Google :

- Gratuit : 2 imports de cours par mois (règle commerciale RévisIA).
- Premium / Établissement : imports non plafonnés par la règle commerciale de RévisIA, sous réserve des quotas du fournisseur Gemini.
- Taille maximale : `MAX_UPLOAD_MB` (45 Mo par défaut ; `NEXT_PUBLIC_MAX_UPLOAD_MB` pour l'affichage côté navigateur). Les PDF de plus de 15 Mo passent par l'API Files de Gemini.

Ces limites internes ne garantissent pas la disponibilité du palier Google. Les limites RPM/TPM/RPD peuvent être atteintes avant le quota RévisIA.

## Confidentialité et usage

La page de tarification Gemini indique que le contenu traité au palier gratuit peut être utilisé pour améliorer les produits Google. En conséquence :

- ne pas téléverser de cours confidentiels ou sous NDA ;
- ne pas envoyer de données personnelles sensibles ni de dossiers d'élèves identifiables ;
- avertir les testeurs avant tout envoi ;
- pour un déploiement commercial traitant des données privées, réévaluer les conditions du palier payant et les obligations de protection des données.

Référence officielle : https://ai.google.dev/gemini-api/docs/pricing

## Bascule automatique entre modèles (RévisIA 2.7)

RévisIA essaie maintenant plusieurs modèles texte dans l'ordre : `gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-3.6-flash` et `gemini-3.8-flash`. En cas de surcharge temporaire (408, 429 ou 5xx), l'application effectue une courte nouvelle tentative avec temporisation, puis passe au modèle suivant. Les identifiants sont configurables avec `GEMINI_MODEL` et `GEMINI_FALLBACK_MODELS` (liste séparée par des virgules).

**Important :** plusieurs modèles ne signifient pas plusieurs quotas. La disponibilité gratuite, les limites et l'accès à chaque modèle dépendent du projet et peuvent changer. La bascule réduit les interruptions liées à la capacité d'un modèle, mais ne peut pas supprimer les erreurs si le projet a épuisé son quota ou si tous les modèles sont surchargés. Consultez la page Rate limits de Google AI Studio. N'ajoutez jamais une clé API côté navigateur.

Références officielles :
- https://ai.google.dev/gemini-api/docs/models
- https://ai.google.dev/gemini-api/docs/troubleshooting
- https://docs.cloud.google.com/gemini/platform/models/retry-strategy

## Annonces administrateur

Après mise à jour du dépôt SQL `supabase/admin.sql` dans Supabase SQL Editor, l'onglet **Annonces** apparaît dans l'administration. Un administrateur peut publier une information, choisir son niveau (information, bonne nouvelle, avertissement ou important), puis masquer ou réactiver une annonce. Les annonces actives sont visibles dans l'espace de tous les utilisateurs connectés.
