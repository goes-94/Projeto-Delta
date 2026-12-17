import { NextRequest, NextResponse } from "next/server";

function sanitizeInstanceSegment(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove acentos
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_") // substitui espaços/caracteres especiais por "_"
    .replace(/^_+|_+$/g, ""); // remove "_" sobrando nas pontas
}

function buildInstanceName(prefixo: string, empresaId: string): string {
  const cleanPrefix = sanitizeInstanceSegment(prefixo);
  const cleanId = sanitizeInstanceSegment(empresaId);

  if (!cleanId) return "";
  if (!cleanPrefix) return cleanId;

  // Evita duplicar "_" entre prefixo e id
  return `${cleanPrefix.replace(/_+$/, "")}_${cleanId}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { empresaId } = body as { empresaId?: string };

    if (!empresaId || !empresaId.trim()) {
      return NextResponse.json(
        { error: "Informe o empresaId da loja." },
        { status: 400 }
      );
    }

    const baseUrl = process.env.EVOLUTION_API_URL?.replace(/\/+$/, "");
    const apiKey = process.env.EVOLUTION_API_KEY;
    const prefixo = process.env.EVOLUTION_INSTANCE_PREFIX || "agenda_viva_";

    if (!baseUrl || !apiKey) {
      return NextResponse.json(
        {
          error:
            "Configure EVOLUTION_API_URL e EVOLUTION_API_KEY nas variáveis de ambiente.",
        },
        { status: 500 }
      );
    }

    const instanceName = buildInstanceName(prefixo, empresaId);
    if (!instanceName) {
      return NextResponse.json(
        { error: "Identificador da loja inválido após sanitização." },
        { status: 400 }
      );
    }

    const headers = {
      "Content-Type": "application/json",
      apikey: apiKey,
    };

    // 1. Verifica se a instância já existe e qual o estado da conexão
    const stateRes = await fetch(
      `${baseUrl}/instance/connectionState/${encodeURIComponent(instanceName)}`,
      { method: "GET", headers, cache: "no-store" }
    );

    let createData: Record<string, any> | null = null;

    if (stateRes.ok) {
      const stateData = await stateRes.json().catch(() => ({}));
      const estado =
        stateData?.instance?.state ||
        stateData?.state ||
        stateData?.instance?.status ||
        "";

      if (estado === "open" || estado === "connected") {
        return NextResponse.json({
          ok: true,
          conectado: true,
          instancia: instanceName,
        });
      }
    } else if (stateRes.status === 404 || stateRes.status === 400) {
      // 2. Cria a instância caso ainda não exista
      const createRes = await fetch(`${baseUrl}/instance/create`, {
        method: "POST",
        headers,
        cache: "no-store",
        body: JSON.stringify({
          instanceName,
          integration: "WHATSAPP-BAILEYS",
          qrcode: true,
        }),
      });

      createData = await createRes.json().catch(() => ({}));

      if (!createRes.ok) {
        return NextResponse.json(
          {
            error:
              createData?.message ||
              createData?.error ||
              `Falha ao criar instância na Evolution API (HTTP ${createRes.status}).`,
            instancia: instanceName,
          },
          { status: createRes.status }
        );
      }
    } else {
      const errText = await stateRes.text().catch(() => "");
      return NextResponse.json(
        {
          error: `Falha ao consultar estado da instância (HTTP ${stateRes.status}).`,
          detalhe: errText.slice(0, 300),
          instancia: instanceName,
        },
        { status: stateRes.status }
      );
    }

    // 3. Solicita o QR Code / pareamento da instância
    const connectRes = await fetch(
      `${baseUrl}/instance/connect/${encodeURIComponent(instanceName)}`,
      { method: "GET", headers, cache: "no-store" }
    );

    const connectData = await connectRes.json().catch(() => ({}));

    const qrcode =
      connectData?.base64 ||
      connectData?.qrcode?.base64 ||
      connectData?.code ||
      connectData?.qrcode?.code ||
      connectData?.pairingCode ||
      createData?.qrcode?.base64 ||
      createData?.qrcode?.code ||
      null;

    return NextResponse.json({
      ok: true,
      conectado: false,
      instancia: instanceName,
      qrcode,
      mensagem: qrcode
        ? undefined
        : "Aguardando geração do QR Code. Clique em Atualizar QR Code em alguns segundos.",
    });
  } catch (error) {
    console.error("Erro ao conectar WhatsApp:", error);
    return NextResponse.json(
      { error: "Erro interno ao iniciar conexão com a Evolution API." },
      { status: 500 }
    );
  }
}