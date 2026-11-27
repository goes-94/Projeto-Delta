import { NextResponse } from "next/server";
import Stripe from "stripe";

export const dynamic = "force-dynamic";

function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY não configurada no ambiente.");
  }

  return new Stripe(secretKey, {
    apiVersion: "2026-11-18.endive" as Stripe.LatestApiVersion,
  });
}

export async function GET(req: Request) {
  try {
    const stripe = getStripe();
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("session_id");

    if (!sessionId) {
      return NextResponse.json(
        { error: "session_id é obrigatório." },
        { status: 400 }
      );
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);

    const isValid =
      session.status === "complete" ||
      session.payment_status === "paid" ||
      session.payment_status === "no_payment_required";

    if (!isValid) {
      return NextResponse.json(
        { error: "Sessão de checkout ainda não concluída." },
        { status: 400 }
      );
    }

    const empresaId =
      session.metadata?.empresaId || session.client_reference_id || "";
    const nome = session.metadata?.nome || "";
    const email = session.metadata?.email || session.customer_email || "";

    return NextResponse.json({
      empresaId,
      nome,
      email,
    });
  } catch (error) {
    console.error("Erro ao consultar sessão do Stripe:", error);
    return NextResponse.json(
      { error: "Não foi possível validar a sessão." },
      { status: 500 }
    );
  }
}