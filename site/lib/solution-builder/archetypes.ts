// Industry archetypes. "proven" ones reuse a model that runs in this demo (SUMMIT, MAISON, VOLT);
// "proposed" ones reuse the same shared model with brand attributes designed for the industry, not yet built.
import catalog from "./catalog.json" with { type: "json" };

export type ArchetypeId = "outdoor" | "fashion" | "electronics" | "beauty" | "home" | "food";

export interface AttributeField { uid: string; type: "text" | "number" | "group"; multiple?: boolean }
export interface Archetype {
  id: ArchetypeId;
  label: string;
  status: "proven" | "proposed";
  reference?: "summit" | "maison" | "volt" | "beauty" | "home" | "food";
  example: string;
  attributes: AttributeField[];
  taxonomies: { uid: string; name: string; terms: string[] }[];
  audiences: [string, string, string];
  voice: string;
  palette: [string, string];
}

type CatalogBrand = (typeof catalog.brands)["summit"];
const fromRef = (b: CatalogBrand): Pick<Archetype, "attributes" | "taxonomies"> => ({
  attributes: b.brandAttributes.fields.map((f) => ({ uid: f.uid, type: f.type as AttributeField["type"], ...("multiple" in f && f.multiple ? { multiple: true } : {}) })),
  taxonomies: b.taxonomies.map((t) => ({ uid: t.uid, name: t.name, terms: t.terms.map((x) => x.name) })),
});

export const ARCHETYPES: Record<ArchetypeId, Archetype> = {
  outdoor: {
    id: "outdoor", label: "Outdoor, travel and experiences", status: "proven", reference: "summit", example: "SUMMIT",
    ...fromRef(catalog.brands.summit),
    audiences: ["Mountain explorers", "Family adventurers", "Weekend hikers"],
    voice: "An experienced guide: calm, concrete, practical. No hype.", palette: ["#1f3b2d", "#c8a96a"],
  },
  fashion: {
    id: "fashion", label: "Fashion, luxury and lifestyle", status: "proven", reference: "maison", example: "MAISON",
    ...fromRef(catalog.brands.maison),
    audiences: ["Style seekers", "Loyal clients", "Gift buyers"],
    voice: "Refined and editorial. Understated confidence, sensory detail, no discount language.", palette: ["#1b1b1b", "#d9c3a5"],
  },
  electronics: {
    id: "electronics", label: "Electronics and components", status: "proven", reference: "volt", example: "VOLT",
    ...fromRef(catalog.brands.volt),
    audiences: ["Gamers", "Creators", "Professionals"],
    voice: "Precise and technical. Exact model names and numbers, no vague performance claims.", palette: ["#0d1117", "#3fb6ff"],
  },
  beauty: {
    id: "beauty", label: "Beauty and personal care", status: "proven", reference: "beauty", example: "LUMIÈRE",
    attributes: [
      { uid: "product_type", type: "text" }, { uid: "skin_types", type: "text", multiple: true }, { uid: "key_ingredients", type: "text", multiple: true },
      { uid: "volume_ml", type: "number" }, { uid: "shade", type: "text" }, { uid: "finish", type: "text" }, { uid: "routine_step", type: "text" },
      { uid: "certifications", type: "text", multiple: true }, { uid: "usage", type: "text" },
    ],
    taxonomies: [{ uid: "product_categories", name: "Product categories", terms: ["Skincare", "Makeup", "Hair", "Fragrance"] }, { uid: "concerns", name: "Concerns", terms: ["Hydration", "Sensitivity", "Radiance"] }],
    audiences: ["Skincare enthusiasts", "Clean beauty", "First-time buyers"],
    voice: "Warm and expert. Explain ingredients plainly; no medical claims.", palette: ["#3a2330", "#f2c6c2"],
  },
  home: {
    id: "home", label: "Home and furniture", status: "proven", reference: "home", example: "NORDHAUS",
    attributes: [
      { uid: "room", type: "text", multiple: true }, { uid: "materials", type: "text", multiple: true }, { uid: "width_cm", type: "number" },
      { uid: "depth_cm", type: "number" }, { uid: "height_cm", type: "number" }, { uid: "weight_kg", type: "number" }, { uid: "assembly", type: "text" },
      { uid: "colorways", type: "text", multiple: true }, { uid: "care", type: "text" },
    ],
    taxonomies: [{ uid: "product_categories", name: "Product categories", terms: ["Living", "Bedroom", "Dining", "Outdoor"] }, { uid: "styles", name: "Styles", terms: ["Scandinavian", "Industrial", "Classic"] }],
    audiences: ["First home", "Design lovers", "Families"],
    voice: "Calm and practical. Real dimensions and materials, lived-in scenes.", palette: ["#2b2a27", "#cdb79e"],
  },
  food: {
    id: "food", label: "Food and beverage", status: "proven", reference: "food", example: "TERROIR",
    attributes: [
      { uid: "origin", type: "text" }, { uid: "net_weight_g", type: "number" }, { uid: "allergens", type: "text", multiple: true },
      { uid: "dietary", type: "text", multiple: true }, { uid: "storage", type: "text" }, { uid: "serving_suggestion", type: "text" }, { uid: "producer", type: "text" },
    ],
    taxonomies: [{ uid: "product_categories", name: "Product categories", terms: ["Pantry", "Drinks", "Sweets", "Gifts"] }, { uid: "occasions", name: "Occasions", terms: ["Everyday", "Celebration", "Gifting"] }],
    audiences: ["Home cooks", "Gift buyers", "Health-minded"],
    voice: "Generous and sensory. Name the producer and the origin; allergen facts exact.", palette: ["#2e1f14", "#e0a458"],
  },
};
