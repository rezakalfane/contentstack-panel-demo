import type { AssistantLocale } from "./constants.ts";

// Visitor-facing text. A typed record per locale (no cast), so a missing French or German key fails the type check.
// The capability is branded "Agentic RAG"; the underlying service is never named here.

export interface Strings {
  askAi: string;
  title: string;
  subtitle: string;
  welcomeTitle: string;
  welcomeTitleProduct: string;
  nowViewing: string;
  generalContext: string;
  overviewQuestion: string;
  suggestedForPage: string;
  welcomeBody: string;
  suggestedHeading: string;
  placeholder: string;
  send: string;
  stop: string;
  newConversation: string;
  close: string;
  expand: string;
  collapse: string;
  you: string;
  assistant: string;
  sources: string;
  noLink: string;
  openSource: string;
  searching: string;
  searchingFor: string;
  retrieved: string;
  writing: string;
  stopped: string;
  retry: string;
  restoring: string;
  disclaimer: string;
  conversationLabel: string;
  errors: Record<"BAD_REQUEST" | "FORBIDDEN" | "RATE_LIMITED" | "BUSY" | "NOT_CONFIGURED" | "UNAVAILABLE" | "TIMEOUT" | "UPSTREAM" | "REFUSED" | "NETWORK", string>;
  insufficient: string;
  truncated: string;
  copyCode: string;
  copied: string;
  copy: string;
  copyAnswer: string;
  copyFailed: string;
  pdf: string;
  pdfAnswer: string;
  pdfConversation: string;
  pdfTitle: string;
  pdfTitleConversation: string;
  pdfGenerating: string;
  pdfRendering: string;
  pdfGenerated: string;
  pdfPreviewOnly: string;
  pdfDownload: string;
  pdfOpen: string;
  pdfClose: string;
  pdfSaveAs: string;
  pdfNoBrowser: string;
  pdfFallback: string;
  pdfWhy: string;
  pdfFailed: string;
  pdfBusy: string;
  pdfRetry: string;
  pdfNotFound: string;
  exported: string;
  brand: string;
}

export const STRINGS: Record<AssistantLocale, Strings> = {
  en: {
    askAi: "Ask AI", title: "Agentic RAG", subtitle: "Answers from the Contentstack documentation",
    welcomeTitle: "Ask about Contentstack", welcomeTitleProduct: "Ask about {name}", nowViewing: "Now viewing", generalContext: "Contentstack documentation", overviewQuestion: "Give me an overview of {name}", suggestedForPage: "Suggested for this page", welcomeBody: "Ask a question and get an answer grounded in the Contentstack documentation, with sources you can open.",
    suggestedHeading: "Suggested questions", placeholder: "Ask a documentation question…", send: "Send", stop: "Stop generating", newConversation: "New conversation",
    close: "Close assistant", expand: "Widen the panel", collapse: "Narrow the panel", you: "You", assistant: "Assistant", sources: "Sources", noLink: "no public link", openSource: "Open in a new tab",
    searching: "Searching the documentation…", searchingFor: "Searching for", retrieved: "passages found", writing: "Writing the answer…", stopped: "Stopped.", retry: "Try again",
    restoring: "Restoring your conversation…", disclaimer: "Answers come from retrieved documentation and can be incomplete. Check the sources.", conversationLabel: "Conversation",
    errors: {
      BAD_REQUEST: "That question could not be sent. Try rephrasing it.", FORBIDDEN: "This request was refused.", RATE_LIMITED: "Too many questions in a short time. Wait a moment and try again.",
      BUSY: "An answer is already being written. Wait for it to finish.", NOT_CONFIGURED: "The assistant is not available right now.", UNAVAILABLE: "The assistant is not available right now. Try again in a moment.",
      TIMEOUT: "The answer took too long. Try again, or ask a narrower question.", UPSTREAM: "The assistant could not answer that. Try rephrasing the question.", REFUSED: "The documentation does not cover that question.", NETWORK: "Connection lost. Check your network and try again.",
    },
    insufficient: "The documentation does not contain enough to answer this.", truncated: "The answer was cut off at its length limit.", copyCode: "Copy code", copied: "Copied",
    copy: "Copy",
    copyAnswer: "Copy the answer with its sources",
    copyFailed: "Copy failed",
    pdf: "PDF",
    pdfAnswer: "Export this answer as a PDF",
    pdfConversation: "Export the whole conversation as a PDF",
    pdfTitle: "Answer as PDF",
    pdfTitleConversation: "Conversation as PDF",
    pdfGenerating: "Generating the PDF…",
    pdfRendering: "Laying out the document…",
    pdfGenerated: "Generated in {s} s",
    pdfPreviewOnly: "Preview of the document · save it with your browser",
    pdfDownload: "Download PDF",
    pdfOpen: "Open in a new tab",
    pdfClose: "Close",
    pdfSaveAs: "Save as PDF",
    pdfNoBrowser: "No browser is available to generate the PDF file here. Press Save as PDF and choose the PDF option in the print dialog.",
    pdfFallback: "This site cannot generate the PDF file itself. Press Save as PDF, then choose the PDF option in the print dialog.",
    pdfWhy: "Why: {detail}",
    pdfFailed: "The document could not be prepared. Try again in a moment.",
    pdfBusy: "Too many exports at once. Wait a moment, then try again.",
    pdfRetry: "Try again",
    pdfNotFound: "This answer is no longer available to export. Ask again, or copy it.",
    exported: "Exported",
    brand: "Launchpad EMEA · Agentic RAG",
  },
  fr: {
    askAi: "Demander à l'IA", title: "Agentic RAG", subtitle: "Réponses issues de la documentation Contentstack",
    welcomeTitle: "Posez une question sur Contentstack", welcomeTitleProduct: "Posez une question sur {name}", nowViewing: "Vous consultez maintenant", generalContext: "Documentation Contentstack", overviewQuestion: "Donne-moi une vue d'ensemble de {name}", suggestedForPage: "Suggestions pour cette page", welcomeBody: "Posez votre question et obtenez une réponse fondée sur la documentation Contentstack, avec des sources que vous pouvez ouvrir.",
    suggestedHeading: "Questions suggérées", placeholder: "Posez une question sur la documentation…", send: "Envoyer", stop: "Arrêter la génération", newConversation: "Nouvelle conversation",
    close: "Fermer l'assistant", expand: "Élargir le panneau", collapse: "Réduire le panneau", you: "Vous", assistant: "Assistant", sources: "Sources", noLink: "pas de lien public", openSource: "Ouvrir dans un nouvel onglet",
    searching: "Recherche dans la documentation…", searchingFor: "Recherche de", retrieved: "passages trouvés", writing: "Rédaction de la réponse…", stopped: "Arrêté.", retry: "Réessayer",
    restoring: "Restauration de votre conversation…", disclaimer: "Les réponses viennent de la documentation retrouvée et peuvent être incomplètes. Vérifiez les sources.", conversationLabel: "Conversation",
    errors: {
      BAD_REQUEST: "Cette question n'a pas pu être envoyée. Essayez de la reformuler.", FORBIDDEN: "Cette demande a été refusée.", RATE_LIMITED: "Trop de questions en peu de temps. Patientez un instant puis réessayez.",
      BUSY: "Une réponse est déjà en cours. Attendez qu'elle se termine.", NOT_CONFIGURED: "L'assistant n'est pas disponible pour le moment.", UNAVAILABLE: "L'assistant n'est pas disponible pour le moment. Réessayez dans un instant.",
      TIMEOUT: "La réponse a pris trop de temps. Réessayez, ou posez une question plus ciblée.", UPSTREAM: "L'assistant n'a pas pu répondre. Essayez de reformuler la question.", REFUSED: "La documentation ne couvre pas cette question.", NETWORK: "Connexion perdue. Vérifiez votre réseau et réessayez.",
    },
    insufficient: "La documentation ne contient pas assez d'éléments pour répondre.", truncated: "La réponse a été coupée à sa limite de longueur.", copyCode: "Copier le code", copied: "Copié",
    copy: "Copier",
    copyAnswer: "Copier la réponse avec ses sources",
    copyFailed: "Échec de la copie",
    pdf: "PDF",
    pdfAnswer: "Exporter cette réponse en PDF",
    pdfConversation: "Exporter toute la conversation en PDF",
    pdfTitle: "Réponse en PDF",
    pdfTitleConversation: "Conversation en PDF",
    pdfGenerating: "Génération du PDF…",
    pdfRendering: "Mise en page du document…",
    pdfGenerated: "Généré en {s} s",
    pdfPreviewOnly: "Aperçu du document · enregistrez-le avec votre navigateur",
    pdfDownload: "Télécharger le PDF",
    pdfOpen: "Ouvrir dans un nouvel onglet",
    pdfClose: "Fermer",
    pdfSaveAs: "Enregistrer en PDF",
    pdfNoBrowser: "Aucun navigateur n'est disponible pour générer le fichier PDF ici. Appuyez sur Enregistrer en PDF et choisissez l'option PDF dans la fenêtre d'impression.",
    pdfFallback: "Ce site ne peut pas générer le fichier PDF lui-même. Appuyez sur Enregistrer en PDF, puis choisissez l'option PDF dans la fenêtre d'impression.",
    pdfWhy: "Raison : {detail}",
    pdfFailed: "Le document n'a pas pu être préparé. Réessayez dans un instant.",
    pdfBusy: "Trop d'exports en même temps. Patientez un instant, puis réessayez.",
    pdfRetry: "Réessayer",
    pdfNotFound: "Cette réponse n'est plus disponible à l'export. Posez à nouveau la question, ou copiez-la.",
    exported: "Exporté le",
    brand: "Launchpad EMEA · Agentic RAG",
  },
  de: {
    askAi: "KI fragen", title: "Agentic RAG", subtitle: "Antworten aus der Contentstack-Dokumentation",
    welcomeTitle: "Fragen zu Contentstack", welcomeTitleProduct: "Fragen zu {name}", nowViewing: "Sie sehen jetzt", generalContext: "Contentstack-Dokumentation", overviewQuestion: "Gib mir einen Überblick über {name}", suggestedForPage: "Vorschläge für diese Seite", welcomeBody: "Stellen Sie eine Frage und erhalten Sie eine Antwort auf Basis der Contentstack-Dokumentation, mit Quellen zum Öffnen.",
    suggestedHeading: "Vorgeschlagene Fragen", placeholder: "Frage zur Dokumentation stellen…", send: "Senden", stop: "Generierung stoppen", newConversation: "Neue Unterhaltung",
    close: "Assistent schließen", expand: "Panel verbreitern", collapse: "Panel verschmälern", you: "Sie", assistant: "Assistent", sources: "Quellen", noLink: "kein öffentlicher Link", openSource: "In neuem Tab öffnen",
    searching: "Dokumentation wird durchsucht…", searchingFor: "Suche nach", retrieved: "Passagen gefunden", writing: "Antwort wird geschrieben…", stopped: "Gestoppt.", retry: "Erneut versuchen",
    restoring: "Ihre Unterhaltung wird wiederhergestellt…", disclaimer: "Antworten stammen aus gefundener Dokumentation und können unvollständig sein. Prüfen Sie die Quellen.", conversationLabel: "Unterhaltung",
    errors: {
      BAD_REQUEST: "Diese Frage konnte nicht gesendet werden. Formulieren Sie sie um.", FORBIDDEN: "Diese Anfrage wurde abgelehnt.", RATE_LIMITED: "Zu viele Fragen in kurzer Zeit. Warten Sie einen Moment und versuchen Sie es erneut.",
      BUSY: "Eine Antwort wird bereits geschrieben. Warten Sie, bis sie fertig ist.", NOT_CONFIGURED: "Der Assistent ist derzeit nicht verfügbar.", UNAVAILABLE: "Der Assistent ist derzeit nicht verfügbar. Versuchen Sie es gleich noch einmal.",
      TIMEOUT: "Die Antwort hat zu lange gedauert. Versuchen Sie es erneut oder stellen Sie eine engere Frage.", UPSTREAM: "Der Assistent konnte das nicht beantworten. Formulieren Sie die Frage um.", REFUSED: "Die Dokumentation deckt diese Frage nicht ab.", NETWORK: "Verbindung unterbrochen. Prüfen Sie Ihr Netzwerk und versuchen Sie es erneut.",
    },
    insufficient: "Die Dokumentation enthält nicht genug, um das zu beantworten.", truncated: "Die Antwort wurde an ihrer Längengrenze abgeschnitten.", copyCode: "Code kopieren", copied: "Kopiert",
    copy: "Kopieren",
    copyAnswer: "Antwort mit Quellen kopieren",
    copyFailed: "Kopieren fehlgeschlagen",
    pdf: "PDF",
    pdfAnswer: "Diese Antwort als PDF exportieren",
    pdfConversation: "Ganze Unterhaltung als PDF exportieren",
    pdfTitle: "Antwort als PDF",
    pdfTitleConversation: "Unterhaltung als PDF",
    pdfGenerating: "PDF wird erstellt…",
    pdfRendering: "Dokument wird gesetzt…",
    pdfGenerated: "In {s} s erstellt",
    pdfPreviewOnly: "Vorschau des Dokuments · mit dem Browser speichern",
    pdfDownload: "PDF herunterladen",
    pdfOpen: "In neuem Tab öffnen",
    pdfClose: "Schließen",
    pdfSaveAs: "Als PDF speichern",
    pdfNoBrowser: "Hier steht kein Browser für die PDF-Erstellung zur Verfügung. Drücken Sie Als PDF speichern und wählen Sie im Druckdialog die PDF-Option.",
    pdfFallback: "Diese Website kann die PDF-Datei nicht selbst erstellen. Drücken Sie Als PDF speichern und wählen Sie im Druckdialog die PDF-Option.",
    pdfWhy: "Grund: {detail}",
    pdfFailed: "Das Dokument konnte nicht vorbereitet werden. Versuchen Sie es gleich noch einmal.",
    pdfBusy: "Zu viele Exporte auf einmal. Warten Sie einen Moment und versuchen Sie es erneut.",
    pdfRetry: "Erneut versuchen",
    pdfNotFound: "Diese Antwort steht nicht mehr zum Export bereit. Fragen Sie erneut oder kopieren Sie sie.",
    exported: "Exportiert am",
    brand: "Launchpad EMEA · Agentic RAG",
  },
};
