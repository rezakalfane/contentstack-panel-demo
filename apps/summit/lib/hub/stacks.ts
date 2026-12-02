export type HubStackId = "summit" | "maison" | "volt";

export interface HubStackMeta {
  id: HubStackId;
  label: string;
  stackName: string;
  apiKey: string;
  region: "eu";
  cmaBase: string;
  branch: string;
  environment: string;
  accent: string;
}

export const HUB_STACKS: readonly HubStackMeta[] = [
  {
    id: "summit",
    label: "SUMMIT",
    stackName: "summit-experience",
    apiKey: process.env.CONTENTSTACK_API_KEY ?? "",
    region: "eu",
    cmaBase: "https://eu-api.contentstack.com",
    branch: "main",
    environment: "preview",
    accent: "#6C5CE7",
  },
  {
    id: "maison",
    label: "MAISON",
    stackName: "maison-experience",
    apiKey: process.env.MAISON_CONTENTSTACK_API_KEY ?? "",
    region: "eu",
    cmaBase: "https://eu-api.contentstack.com",
    branch: "main",
    environment: "preview",
    accent: "#B45309",
  },
  {
    id: "volt",
    label: "VOLT",
    stackName: "volt-experience",
    apiKey: process.env.VOLT_CONTENTSTACK_API_KEY ?? "",
    region: "eu",
    cmaBase: "https://eu-api.contentstack.com",
    branch: "main",
    environment: "preview",
    accent: "#0284C7",
  },
] as const;

export const DEFAULT_HUB_STACK: HubStackId = "summit";

export function isHubStackId(value: string | undefined | null): value is HubStackId {
  return value === "summit" || value === "maison" || value === "volt";
}

export function getHubStack(id?: string | null): HubStackMeta {
  return HUB_STACKS.find((s) => s.id === id) ?? HUB_STACKS[0]!;
}
