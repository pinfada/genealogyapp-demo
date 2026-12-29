// Préfixe de montage de l'application, et helper pour l'appliquer.
//
// POURQUOI. Un appel « /api/notifications » désigne la racine du DOMAINE, pas
// l'application. Tant que celle-ci est servie à la racine, les deux coïncident
// et rien ne le révèle. Dès qu'elle vit sous un sous-chemin — reverse proxy,
// review app, sandbox railsbox montée sous /<depot>/app/ — l'appel sort du
// périmètre de l'application : la page s'affiche normalement et c'est le
// premier CLIC qui casse, chez l'utilisateur.
//
// La valeur vient de Rails (config.relative_url_root), exposée par le layout
// dans une balise meta. Elle est VIDE en déploiement classique : préfixer
// devient alors une opération neutre, et ce module ne coûte rien.

/** Racine sous laquelle l'application est montée. Chaîne vide à la racine. */
export const BASE = document.querySelector('meta[name="app-base"]')?.content ?? "";

/**
 * Applique le préfixe de montage à un chemin absolu de l'application.
 * @param {string} suite chemin commençant par « / » (« /api/notifications »)
 * @returns {string} chemin utilisable par fetch, XHR ou un routeur
 */
export const chemin = (suite) => `${BASE}${suite}`;
