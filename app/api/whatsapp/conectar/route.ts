import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { empresaId } = body as { empresaId?: string };

    if (!empresaId) {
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

    const instanceName = `${prefixo}${empresaId}`;
    const headers = {
      "Content-Type": "application/json",
      apikey: apiKey,
    };

    // 1. Verifica se a instância já existe e qual o estado da conexão
    const stateRes = await fetch(
      `${baseUrl}/instance/connectionState/${encodeURIComponent(instanceName)}`,
      { method: "GET", headers }
    );

    if (stateRes.ok) {
      const stateData = await stateRes.json().catch(() => ({}));
      const estado =
        stateData?.instance?.state || stateData?.state || "";

      if (estado === "open" || estado === "connected") {
        return NextResponse.json({
          ok: true,
          conectado: true,
          instancia: instanceName,
        });
      }
    } else {
      // 2. Cria a instância caso ainda não exista
      await fetch(`${baseUrl}/instance/create`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          instanceName,
          integration: "WHATSAPP-BAILEYS",
          qrcode: true,
        }),
      });
    }

    // 3. Solicita o QR Code / pareamento da instância
    const connectRes = await fetch(
      `${baseUrl}/instance/connect/${encodeURIComponent(instanceName)}`,
      { method: "GET", headers }
    );

    const connectData = await connectRes.json().catch(() => ({}));
    const qrcode =
      connectData?.base64 ||
      connectData?.qrcode?.base64 ||
      connectData?.code ||
      connectData?.pairingCode ||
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