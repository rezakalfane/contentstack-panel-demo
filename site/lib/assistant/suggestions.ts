import type { AssistantLocale, Product } from "./constants.ts";

/** Suggested questions per page topic. A small map; the default set is used when the page has no product. */
export const SUGGESTIONS: Record<Product | "general", Record<AssistantLocale, string[]>> = {
  personalize: {
    en: ["How does Contentstack Personalize work?", "How are impressions tracked?", "How does Personalize integrate with Launch?"],
    fr: ["Comment fonctionne Contentstack Personalize ?", "Comment les impressions sont-elles suivies ?", "Comment Personalize s'intègre-t-il avec Launch ?"],
    de: ["Wie funktioniert Contentstack Personalize?", "Wie werden Impressionen erfasst?", "Wie lässt sich Personalize in Launch integrieren?"],
  },
  "visual-editor": {
    en: ["How do I configure Visual Editor?", "What is required for live preview?", "How does visual editing affect publishing?"],
    fr: ["Comment configurer Visual Editor ?", "Que faut-il pour la prévisualisation en direct ?", "Comment l'édition visuelle influence-t-elle la publication ?"],
    de: ["Wie konfiguriere ich den Visual Editor?", "Was wird für die Live-Vorschau benötigt?", "Wie wirkt sich die visuelle Bearbeitung auf die Veröffentlichung aus?"],
  },
  automate: {
    en: ["What workflows can Automate support?", "How can Automate interact with webhooks?", "How should failures be handled?"],
    fr: ["Quels workflows Automate peut-il prendre en charge ?", "Comment Automate peut-il interagir avec les webhooks ?", "Comment gérer les échecs ?"],
    de: ["Welche Workflows kann Automate unterstützen?", "Wie kann Automate mit Webhooks interagieren?", "Wie sollten Fehler behandelt werden?"],
  },
  general: {
    en: ["What is a content type in Contentstack?", "How do environments and publishing work?", "How does Live Preview work?"],
    fr: ["Qu'est-ce qu'un type de contenu dans Contentstack ?", "Comment fonctionnent les environnements et la publication ?", "Comment fonctionne Live Preview ?"],
    de: ["Was ist ein Content-Typ in Contentstack?", "Wie funktionieren Umgebungen und Veröffentlichung?", "Wie funktioniert Live Preview?"],
  },
};

export const suggestionsFor = (product: Product | null, locale: AssistantLocale): string[] => SUGGESTIONS[product ?? "general"][locale];
