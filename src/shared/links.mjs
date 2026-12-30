// src/shared/links.mjs
//
// The two places a visitor can reach the person behind the site. Shared so the
// React gallery footer and the prerendered static pages (/places/, /license/)
// cannot drift apart — the address previously existed as a literal in Grid.jsx
// and again as CONTACT_EMAIL in licensePage.mjs.
//
// No Node built-ins here: this is imported by the frontend bundle as well as
// the prerender scripts.

/**
 * The photographer, by name. "Abstract Altitudes" is the site; this is the
 * person behind it, so a search for the name finds the work (structured data,
 * the visible credit lines and the author meta tag all use it).
 */
export const PHOTOGRAPHER = "Matthias Wettstein";

/** Aliased address, so the real mailbox is not published. */
export const CONTACT_EMAIL = "contact@abstractaltitudes.anonaddy.com";

/** mailto: with a subject, so enquiries arrive pre-labelled. */
export function mailtoUrl(subject) {
  return subject
    ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`
    : `mailto:${CONTACT_EMAIL}`;
}

/** Tip jar. Licensing enquiries go to the email above, not here. */
export const SUPPORT_URL = "https://buymeacoffee.com/wrangel";
export const SUPPORT_LABEL = "Buy me a coffee";

/**
 * Other things I have built. Shown in the gallery footer and mirrored into the
 * Person `sameAs` in index.html, which is what ties the projects to the same
 * entity in a search engine's graph — keep the two lists in step.
 *
 * Hosted apps only — a repository is not something a gallery visitor wants.
 */
export const PROJECTS = [
  {
    // The canonical address; the source lives at wrangel/krankenkasse.
    href: "https://viaprima.ch",
    label: "viaprima",
    note: "Swiss health insurance: which deductible is cheapest, from the official BAG premium data",
  },
];
