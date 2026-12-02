// One-click example setups ("Start from an example"). Each is a complete, valid input.
import { DEFAULT_INPUT, type SolutionInput } from "./blueprint.ts";

const base = (over: Partial<SolutionInput>): SolutionInput => ({ ...structuredClone(DEFAULT_INPUT), ...over });
const features = (f: Partial<SolutionInput["features"]>): SolutionInput["features"] => ({ personalize: false, lytics: false, agents: false, brandKit: false, dam: false, governance: false, ...f });

export interface Preset { id: string; label: string; hint: string; input: SolutionInput }

export const PRESETS: Preset[] = [
  { id: "duo", label: "Outdoor + fashion duo", hint: "2 brands, 3 languages, everything on", input: base({}) },
  { id: "electronics", label: "Electronics trio", hint: "3 brands, 3 languages, personalization", input: base({
    client: "Voltage Group", masterLocale: "en-us", locales: ["de-de", "fr-fr"],
    brands: [{ name: "Voltix", archetype: "electronics" }, { name: "Pixel Forge", archetype: "electronics" }, { name: "Circuit Lab", archetype: "electronics" }],
    features: features({ personalize: true, dam: true, governance: true }), content: { products: 20, collections: 4, stories: 3 }, estimate: "demo" }) },
  { id: "beauty", label: "Beauty launch", hint: "1 brand, 3 languages, voice and agents", input: base({
    client: "Lumière Beauty", masterLocale: "en-gb", locales: ["fr-fr", "it-it"],
    brands: [{ name: "Lumière", archetype: "beauty" }],
    features: features({ personalize: true, agents: true, brandKit: true, dam: true, governance: true }), content: { products: 12, collections: 3, stories: 4 }, estimate: "demo" }) },
  { id: "house", label: "Luxury house, live", hint: "1 brand, 4 languages, live delivery", input: base({
    client: "Maison Arden", masterLocale: "en-us", locales: ["fr-fr", "it-it", "ja-jp"],
    brands: [{ name: "Arden", archetype: "fashion" }],
    features: features({ personalize: true, lytics: true, brandKit: true, dam: true, governance: true }), content: { products: 30, collections: 6, stories: 6 }, estimate: "live" }) },
];
