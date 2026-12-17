import { readRecords, targetKey } from './workspaceClient';
export const storageKey = targetKey;
export const scopeOptions = ["Review required", "In scope", "Out of scope"] as const;

export type Target = {
  id: string;
  name: string;
  url: string;
  owner: string;
  environment: string;
  authorization: string;
  inScope?: string;
  outOfScope?: string;
  approvedBy?: string;
  expiresOn?: string;
  scope: (typeof scopeOptions)[number];
};

export const fields = [
  { name: "name", label: "Application name", required: true },
  { name: "url", label: "Base URL", required: true },
  { name: "owner", label: "Owner", required: false },
  { name: "environment", label: "Hosting environment", required: false },
  { name: "authorization", label: "Written authorization reference", required: false },
] as const;

export function loadInventory(browserOnly = false): { targets: Target[]; error: string } {
  try {
    const saved = readRecords(storageKey, browserOnly);
    if (saved === null) return { targets: [], error: "" };

    const entries: unknown = JSON.parse(saved);
    if (!Array.isArray(entries) || !entries.every((entry) =>
      entry && typeof entry.id === "string" &&
      fields.every(({ name }) => typeof entry[name] === "string") &&
      scopeOptions.includes(entry.scope)
    )) {
      throw new Error("Invalid target inventory");
    }
    return { targets: entries, error: "" };
  } catch {
    return { targets: [], error: "Saved targets could not be read from this browser." };
  }
}

