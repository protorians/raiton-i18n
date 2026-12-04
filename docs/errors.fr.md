[English](./errors.md) | **Français**

# Catalogue d'erreurs — @raiton/i18n

Chaque erreur possède un code stable, un statut HTTP, un message français par défaut et une
ancre de documentation. Les codes ne révèlent jamais l'existence d'un enregistrement ou d'un
tenant.

| Code | Statut | Signification | Remédiation |
|---|---|---|---|
| `I18N_CONFIG_INVALID` | 500 | La configuration est invalide. | Corrigez le champ signalé ; exécutez `raiton i18n doctor`. |
| `I18N_CONTRACT_INCOMPATIBLE` | 500 | La version de configuration ou de contrat est incompatible. | Suivez `docs/migration.md`. |
| `I18N_CAPABILITY_UNKNOWN` | 500 | Capacité inconnue. | Utilisez un identifiant, code ou alias de `CAPABILITIES`. |
| `I18N_CAPABILITY_DEPENDENCY` | 500 | Une dépendance de capacité manque. | Activez la capacité requise ; les dépendances sont tirées par `resolveCapabilities`. |
| `I18N_CAPABILITY_DISABLED` | 403 | La capacité est désactivée. | Activez-la dans la configuration. |
| `I18N_ADAPTER_MISSING` | 500 | Aucun adaptateur de persistance. | Fournissez `MemoryI18nAdapter` ou un adaptateur généré. |
| `I18N_ADAPTER_INCOMPLETE` | 500 | L'adaptateur ne supporte pas une capacité active. | Implémentez les opérations manquantes. |
| `I18N_TENANT_REQUIRED` | 403 | Un tenant est requis. | Résolvez le tenant côté serveur. |
| `I18N_TENANT_FORBIDDEN` | 403 | Accès inter-tenant refusé. | Interrogez avec le tenant effectif. |
| `I18N_LOCALE_INVALID` | 422 | Locale mal formée ou non supportée. | Utilisez une locale BCP 47 supportée. |
| `I18N_LOCALE_NOT_FOUND` | 404 | Locale non enregistrée. | Enregistrez-la ou publiez son catalogue. |
| `I18N_DEFAULT_LOCALE_MISSING` | 500 | La locale par défaut est absente des locales supportées. | Ajoutez-la à `supportedLocales`. |
| `I18N_NAMESPACE_NOT_FOUND` | 404 | Namespace inconnu. | Déclarez-le ou publiez son catalogue. |
| `I18N_CATALOG_NOT_FOUND` | 404 | Catalogue inconnu. | Publiez le namespace/la locale/la version. |
| `I18N_CATALOG_CONFLICT` | 409 | Le checksum d'une version active a changé. | Incrémentez la version ou publiez un brouillon. |
| `I18N_CATALOG_INVALID` | 422 | Le catalogue est invalide. | Corrigez le champ signalé. |
| `I18N_MESSAGE_NOT_FOUND` | 404 | La clé du message est absente. | Ajoutez la clé ou activez le fallback tolérant. |
| `I18N_MESSAGE_INVALID` | 422 | Message ICU mal formé. | Corrigez les accolades, options ou l'option `other` obligatoire. |
| `I18N_MESSAGE_DUPLICATE` | 409 | Clé dupliquée dans un catalogue. | Conservez une seule définition par clé. |
| `I18N_TRANSLATION_NOT_FOUND` | 404 | Traduction absente. | Publiez le catalogue de la locale. |
| `I18N_VARIABLE_MISSING` | 422 | Variable ICU requise absente. | Passez la variable ou désactivez le mode strict. |
| `I18N_OVERRIDE_INVALID` | 422 | Surcharge tenant invalide. | Corrigez le tenant, la priorité, l'ICU ou la fenêtre de validité. |
| `I18N_OVERRIDE_NOT_FOUND` | 404 | Surcharge inconnue. | Vérifiez l'identifiant et le tenant. |
| `I18N_OVERRIDE_DISABLED` | 403 | Les surcharges sont désactivées. | Activez `overrides.enabled`. |
| `I18N_CI_FAILED` | 409 | Le contrôle CI a échoué. | Corrigez les clés manquantes, invalides ou obsolètes. |
| `I18N_EXTRACTION_FAILED` | 422 | Aucune entrée source pour l'extraction. | Fournissez des fichiers ou extraits. |
| `I18N_BUDGET_EXCEEDED` | 429 | Quota ou budget dépassé. | Inspectez la dimension signalée. |
