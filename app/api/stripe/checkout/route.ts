import { NextResponse } from "next/server";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-11-18.endive" as Stripe.LatestApiVersion,
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      empresaId,
      nome,
      email,
      priceId = process.env.STRIPE_PRICE_ID || "price_1UfqDAA6MFAsDBUIQjqhTb4i",
      trialDays = 7,
    } = body;

    if (!empresaId) {
      return NextResponse.json(
        { error: "empresaId é obrigatório" },
        { status: 400 }
      );
    }

    const origin = req.headers.get("origin") || "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      ...(email ? { customer_email: email } : {}),
      client_reference_id: empresaId,
      line_items: [{ price: priceId, quantity: 1 }],
      subscription_data: {
        ...(trialDays > 0 ? { trial_period_days: trialDays } : {}),
        metadata: {
          empresaId,
          ...(nome ? { nome } : {}),
          ...(email ? { email } : {}),
        },
      },
      metadata: {
        empresaId,
        ...(nome ? { nome } : {}),
        ...(email ? { email } : {}),
      },
      success_url: `${origin}/assinatura/sucesso?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/assinatura`,
    });

    return NextResponse.json({ url: session.url, id: session.id });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao criar sessão de checkout";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}