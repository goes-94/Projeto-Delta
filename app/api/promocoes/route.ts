import { NextRequest, NextResponse } from "next/server";
import { resolveEvolutionInstanceName } from "@/lib/evolution";

interface EnvioItem {
  clienteId?: string;
  nome?: string;
  whatsapp?: string;
  mensagem?: string;
}

interface ResultadoEnvio {
  clienteId?: string;
  nome?: string;
  whatsapp: string;
  status: "enviado" | "erro";
  detalhe?: string;
}

function normalizarTelefoneBR(fone?: string) {
  const digitos = (fone || "").replace(/\D/g, "");
  if (!digitos) return "";
  return digitos.startsWith("55") ? digitos : `55${digitos}`;
}

function aguardar(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { empresaId, envios, instanciaSalva } = body as {
      empresaId?: string;
      envios?: EnvioItem[];
      instanciaSalva?: string | null;
    };

    if (!empresaId || !Array.isArray(envios) || envios.length === 0) {
      return NextResponse.json(
        { error: "Informe empresaId e uma lista de envios." },
        { status: 400 }
      );
    }

    const baseUrl = process.env.EVOLUTION_API_URL?.trim().replace(/\/+$/, "");
    const apiKey = process.env.EVOLUTION_API_KEY?.trim();
    const prefixo = process.env.EVOLUTION_INSTANCE_PREFIX || "agenda_viva_";
    const delayMs = Math.max(
      1500,
      Number(process.env.EVOLUTION_BATCH_DELAY_MS || 4000)
    );

    if (!baseUrl || !apiKey) {
      return NextResponse.json(
        {
          error:
            "Configure EVOLUTION_API_URL e EVOLUTION_API_KEY nas variáveis de ambiente.",
        },
        { status: 500 }
      );
    }

    const instanceName = await resolveEvolutionInstanceName({
      baseUrl,
      apiKey,
      prefixo,
      empresaId,
      instanciaSalva: instanciaSalva ?? null,
    });

    const resultados: ResultadoEnvio[] = [];

    for (let i = 0; i < envios.length; i++) {
      const item = envios[i];
      const numero = normalizarTelefoneBR(item.whatsapp);
      const texto = (item.mensagem || "").trim();

      if (!numero || !texto) {
        resultados.push({
          clienteId: item.clienteId,
          nome: item.nome,
          whatsapp: item.whatsapp || "",
          status: "erro",
          detalhe: "Número ou mensagem inválidos.",
        });
        continue;
      }

      try {
        const resposta = await fetch(
          `${baseUrl}/message/sendText/${encodeURIComponent(instanceName)}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: apiKey,
            },
            body: JSON.stringify({
              number: numero,
              text: texto,
            }),
          }
        );

        if (!resposta.ok) {
          const erroTexto = await resposta.text();
          resultados.push({
            clienteId: item.clienteId,
            nome: item.nome,
            whatsapp: numero,
            status: "erro",
            detalhe: erroTexto || `HTTP ${resposta.status}`,
          });
        } else {
          resultados.push({
            clienteId: item.clienteId,
            nome: item.nome,
            whatsapp: numero,
            status: "enviado",
          });
        }
      } catch (err: any) {
        resultados.push({
          clienteId: item.clienteId,
          nome: item.nome,
          whatsapp: numero,
          status: "erro",
          detalhe: err?.message || "Falha de comunicação com Evolution API.",
        });
      }

      if (i < envios.length - 1) {
        await aguardar(delayMs);
      }
    }

    const enviadosCount = resultados.filter((r) => r.status === "enviado").length;

    return NextResponse.json({
      ok: true,
      empresaId,
      instancia: instanceName,
      total: resultados.length,
      enviados: enviadosCount,
      erros: resultados.length - enviadosCount,
      resultados,
    });
  } catch (error) {
    console.error("Erro no lote de promoções:", error);
    return NextResponse.json(
      { error: "Erro interno ao processar o lote de promoções." },
      { status: 500 }
    );
  }
}