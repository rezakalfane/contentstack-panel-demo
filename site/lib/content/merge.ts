// Same semantics as contentstack/seed/seed.py `merge`:
// objects merge by key; arrays of plain objects merge by index; arrays of primitives or
// references ({"$ref"}) replace the base array.
type Json = unknown;

function isPlainObject(v: Json): v is Record<string, Json> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isReplaceList(list: Json[]): boolean {
  return list.some((x) => !isPlainObject(x) || "$ref" in x);
}

export function merge<T = Json>(base: Json, over: Json): T {
  if (over === undefined || over === null) return structuredClone(base) as T;
  if (isPlainObject(base) && isPlainObject(over)) {
    const out: Record<string, Json> = structuredClone(base);
    for (const [k, v] of Object.entries(over)) out[k] = merge(base[k], v);
    return out as T;
  }
  if (Array.isArray(base) && Array.isArray(over)) {
    if (isReplaceList(over)) return structuredClone(over) as T;
    const n = Math.max(base.length, over.length);
    return Array.from({ length: n }, (_, i) => merge(base[i], over[i])) as T;
  }
  return structuredClone(over) as T;
}
