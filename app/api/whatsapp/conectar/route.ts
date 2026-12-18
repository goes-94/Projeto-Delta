import { NextRequest, NextResponse } from "next/server";

function sanitizeInstanceSegment(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function buildInstanceName(prefixo: string, empresaId: string): string {
  const cleanPrefix = sanitizeInstanceSegment(prefixo);
  let cleanId = sanitizeInstanceSegment(empresaId);

  if (!cleanId) return "";
  if (!cleanPrefix) return cleanId;

  const prefixSemBorda = cleanPrefix.replace(/_+$/, "");

  // Evita duplicar o prefixo caso o empresaId já venha com ele
  if (cleanId === prefixSemBorda) return "";
  if (cleanId.startsWith(`${prefixSemBorda}_`)) {
    cleanId = cleanId.slice(prefixSemBorda.length + 1);
  }

  return cleanId ? `${prefixSemBorda}_${cleanId}` : "";
}

function extractQrCode(payload: any): string | null {
  if (!payload || typeof payload !== "object") return null;

  const candidate =
    payload?.base64 ||
    payload?.qrcode?.base64 ||
    payload?.qr?.base64 ||
    payload?.code ||
    payload?.qrcode?.code ||
    payload?.qr?.code ||
    payload?.pairingCode ||
    null;

  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractConnectionState(payload: any): string {
  if (!payload || typeof payload !== "object") return "";
  return String(
    payload?.instance?.state ||
      payload?.state ||
      payload?.instance?.status ||
      payload?.status ||
      ""
  ).toLowerCase();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawEmpresaId =
      typeof body?.empresaId === "string" ? body.empresaId.trim() : "";
    const forceRecreate = Boolean(body?.forceRecreate);

    if (!rawEmpresaId) {
      return NextResponse.json(
        { error: "Informe o empresaId da loja." },
        { status: 400 }
      );
    }

    const baseUrl = process.env.EVOLUTION_API_URL?.trim().replace(/\/+$/, "");
    const apiKey = process.env.EVOLUTION_API_KEY?.trim();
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

    const instanceName = buildInstanceName(prefixo, rawEmpresaId);
    if (!instanceName) {
      return NextResponse.json(
        { error: "Identificador da loja inválido após sanitização." },
        { status: 400 }
      );
    }

    const encodedName = encodeURIComponent(instanceName);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      apikey: apiKey,
    };

    if (forceRecreate) {
      await fetch(`${baseUrl}/instance/delete/${encodedName}`, {
        method: "DELETE",
        headers,
        cache: "no-store",
      }).catch(() => null);
    }

    const stateRes = await fetch(
      `${baseUrl}/instance/connectionState/${encodedName}`,
      { method: "GET", headers, cache: "no-store" }
    );

    let createData: Record<string, any> | null = null;
    let instanceExists = stateRes.ok;

    if (stateRes.ok) {
      const stateData = await stateRes.json().catch(() => ({}));
      const estado = extractConnectionState(stateData);

      if (estado === "open" || estado === "connected") {
        return NextResponse.json({
          ok: true,
          conectado: true,
          instancia: instanceName,
        });
      }
    } else if (stateRes.status === 404 || stateRes.status === 400) {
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
              createData?.response?.message?.[0] ||
              createData?.message ||
              createData?.error ||
              `Falha ao criar instância na Evolution API (HTTP ${createRes.status}).`,
            instancia: instanceName,
          },
          { status: createRes.status }
        );
      }
      instanceExists = true;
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

    let connectData: Record<string, any> = {};
    let qrcode = extractQrCode(createData);

    if (instanceExists) {
      const connectRes = await fetch(
        `${baseUrl}/instance/connect/${encodedName}`,
        { method: "GET", headers, cache: "no-store" }
      );

      connectData = await connectRes.json().catch(() => ({}));

      if (connectRes.status === 404 && !createData) {
        const retryCreateRes = await fetch(`${baseUrl}/instance/create`, {
          method: "POST",
          headers,
          cache: "no-store",
          body: JSON.stringify({
            instanceName,
            integration: "WHATSAPP-BAILEYS",
            qrcode: true,
          }),
        });

        const retryCreateData = await retryCreateRes.json().catch(() => ({}));
        if (retryCreateRes.ok) {
          createData = retryCreateData;
          qrcode = extractQrCode(retryCreateData);
          const retryConnectRes = await fetch(
            `${baseUrl}/instance/connect/${encodedName}`,
            { method: "GET", headers, cache: "no-store" }
          );
          connectData = await retryConnectRes.json().catch(() => ({}));
        }
      }

      qrcode = extractQrCode(connectData) || qrcode;
    }

    const estadoFinal = extractConnectionState(connectData);
    if (estadoFinal === "open" || estadoFinal === "connected") {
      return NextResponse.json({
        ok: true,
        conectado: true,
        instancia: instanceName,
      });
    }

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