import type { Locale } from "./locales";

const STRINGS = {
  en: {
    hours: "h", minutes: "min", products: "Products", menu: "Menu", mainNavigation: "Main navigation", modules: "Modules", outcome: "What you can do afterwards", certification: "Certification",
    expert: "Your expert", agenda: "Agenda", host: "Host", seats: "seats", register: "Register (demo)", viewPath: "View path",
    viewEvent: "Details", allIndustries: "All industries", backHome: "Back to Launchpad", viewingAs: "Viewing as",
    persona: "Persona", personaNote: "Demo attribute sent to Contentstack Personalize. Not a login.", consentText: "Allow anonymous behavioral analytics (Lytics, demo) to tailor recommendations?", consentAccept: "Allow", consentDecline: "Decline", consentOn: "Analytics: on (turn off)", consentOff: "Analytics: off (turn on)", language: "Language", requirements: "Requirements", benefits: "Benefits", stage: "Deal stage",
    role: { developer: "Developer", seller: "Seller", architect: "Architect", agent_builder: "Agent builder" },
    format: { build_day: "Build Day", office_hours: "Office hours", webinar: "Webinar", bootcamp: "Bootcamp" },
    kind: { video: "Video", lab: "Lab", quiz: "Quiz", live: "Live" },
    level: { foundation: "Foundation", practitioner: "Practitioner", expert: "Expert" },
    notFound: "This page does not exist.",
  },
  de: {
    hours: "Std.", minutes: "Min.", products: "Produkte", menu: "Menü", mainNavigation: "Hauptnavigation", modules: "Module", outcome: "Das können Sie danach", certification: "Zertifizierung",
    expert: "Ihr Experte", agenda: "Ablauf", host: "Gastgeber", seats: "Plätze", register: "Anmelden (Demo)", viewPath: "Pfad ansehen",
    viewEvent: "Details", allIndustries: "Alle Branchen", backHome: "Zurück zu Launchpad", viewingAs: "Ansicht als",
    persona: "Persona", personaNote: "Demo-Attribut für Contentstack Personalize. Kein Login.", consentText: "Anonyme Verhaltensanalyse (Lytics, Demo) für passende Empfehlungen erlauben?", consentAccept: "Erlauben", consentDecline: "Ablehnen", consentOn: "Analyse: an (ausschalten)", consentOff: "Analyse: aus (einschalten)", language: "Sprache", requirements: "Voraussetzungen", benefits: "Vorteile", stage: "Deal-Phase",
    role: { developer: "Entwicklung", seller: "Vertrieb", architect: "Architektur", agent_builder: "Agent Builder" },
    format: { build_day: "Build Day", office_hours: "Office Hours", webinar: "Webinar", bootcamp: "Bootcamp" },
    kind: { video: "Video", lab: "Lab", quiz: "Quiz", live: "Live" },
    level: { foundation: "Einstieg", practitioner: "Fortgeschritten", expert: "Experte" },
    notFound: "Diese Seite gibt es nicht.",
  },
  fr: {
    hours: "h", minutes: "min", products: "Produits", menu: "Menu", mainNavigation: "Navigation principale", modules: "Modules", outcome: "Ce que vous saurez faire", certification: "Certification",
    expert: "Votre expert", agenda: "Programme", host: "Animé par", seats: "places", register: "S'inscrire (démo)", viewPath: "Voir le parcours",
    viewEvent: "Détails", allIndustries: "Tous les secteurs", backHome: "Retour à Launchpad", viewingAs: "Vue en tant que",
    persona: "Persona", personaNote: "Attribut de démo envoyé à Contentstack Personalize. Pas une connexion.", consentText: "Autoriser l'analyse comportementale anonyme (Lytics, démo) pour adapter les recommandations ?", consentAccept: "Autoriser", consentDecline: "Refuser", consentOn: "Analyse : activée (désactiver)", consentOff: "Analyse : désactivée (activer)", language: "Langue", requirements: "Conditions", benefits: "Avantages", stage: "Étape de la vente",
    role: { developer: "Développeur", seller: "Commercial", architect: "Architecte", agent_builder: "Agent builder" },
    format: { build_day: "Build Day", office_hours: "Office hours", webinar: "Webinaire", bootcamp: "Bootcamp" },
    kind: { video: "Vidéo", lab: "Atelier", quiz: "Quiz", live: "Live" },
    level: { foundation: "Fondamentaux", practitioner: "Praticien", expert: "Expert" },
    notFound: "Cette page n'existe pas.",
  },
} as const;

export type Dict = (typeof STRINGS)["en"];
export function t(locale: Locale): Dict {
  return STRINGS[locale] as unknown as Dict;
}

const INTL: Record<Locale, string> = { en: "en-GB", de: "de-DE", fr: "fr-FR" };
export function formatDate(iso: string | undefined, locale: Locale): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat(INTL[locale], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
}
