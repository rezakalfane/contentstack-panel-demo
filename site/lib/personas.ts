// Demo visitor contexts. These are NOT authenticated identities: the visitor picks one, and in live mode the choice is
// sent to Contentstack Personalize as the custom attribute `demo_persona`, which the audiences match on.
// In fixtures mode (offline) the same ids select the fixture `variants` (simulated, labelled as such).

export type Audience = "new_partner_developer" | "partner_seller" | "elite_partner";

export interface Persona {
  id: string; // value of the Personalize attribute `demo_persona`
  name: string;
  label: string;
  audiences: Audience[]; // fixture variants applied in fixtures mode
}

export const PERSONAS: Persona[] = [
  { id: "anonymous", name: "Visitor", label: "Anonymous visitor", audiences: [] },
  { id: "new-partner-developer", name: "Lena", label: "New partner · developer (Munich agency)", audiences: ["new_partner_developer"] },
  { id: "partner-seller", name: "Tom", label: "Partner seller", audiences: ["partner_seller"] },
  { id: "elite-partner", name: "Aisha", label: "Elite partner", audiences: ["elite_partner"] },
];

export const DEFAULT_PERSONA = "anonymous";
export const PERSONA_COOKIE = "launchpad_demo_persona";
export const PERSONA_HEADER = "x-launchpad-persona";
export const PERSONALIZE_ATTRIBUTE = "demo_persona";

export function getPersona(id: string | null | undefined): Persona {
  return PERSONAS.find((p) => p.id === id) ?? PERSONAS[0];
}
