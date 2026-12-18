export function sanitizeInstanceSegment(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function buildInstanceName(prefixo: string, empresaId: string): string {
  const cleanPrefix = sanitizeInstanceSegment(prefixo);
  let cleanId = sanitizeInstanceSegment(empresaId);

  if (!cleanId) return "";
  if (!cleanPrefix) return cleanId;

  const prefixSemBorda = cleanPrefix.replace(/_+$/, "");
  if (cleanId === prefixSemBorda) return "";
  if (cleanId.startsWith(`${prefixSemBorda}_`)) {
    cleanId = cleanId.slice(prefixSemBorda.length + 1);
  }

  return cleanId ? `${prefixSemBorda}_${cleanId}` : "";
}

export async function resolveEvolutionInstanceName(params: {
  baseUrl: string;
  apiKey: string;
  prefixo: string;
  empresaId: string;
  instanciaSalva?: string | null;
}): Promise<string> {
  const { baseUrl, apiKey, prefixo, empresaId, instanciaSalva } = params;
  const candidate =
    buildInstanceName(prefixo, empresaId) ||
    sanitizeInstanceSegment(instanciaSalva || "");

  const res = await fetch(`${baseUrl}/instance/fetchInstances`, {
    method: "GET",
    headers: { apikey: apiKey },
    cache: "no-store",
  });

  if (!res.ok) return candidate;

  const list = await res.json().catch(() => []);
  if (!Array.isArray(list) || list.length === 0) return candidate;

  const targetKey = sanitizeInstanceSegment(candidate);
  const empresaKey = sanitizeInstanceSegment(empresaId);

  const match =
    list.find((item: any) => sanitizeInstanceSegment(item?.name || "") === targetKey) ||
    list.find((item: any) => {
      const n = sanitizeInstanceSegment(item?.name || "");
      return empresaKey && (n === empresaKey || n.endsWith(`_${empresaKey}`));
    }) ||
    list.find((item: any) => item?.connectionStatus === "open");

  return match?.name || candidate;
}