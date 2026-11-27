import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getAdminDb } from "@/lib/firebaseAdmin";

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

export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature || !webhookSecret) {
    console.error("WEBHOOK 400: stripe-signature ou STRIPE_WEBHOOK_SECRET ausente", {
      hasSignature: Boolean(signature),
      hasSecret: Boolean(webhookSecret),
    });
    return NextResponse.json(
      { error: "Assinatura ou STRIPE_WEBHOOK_SECRET ausente" },
      { status: 400 }
    );
  }

  let event: Stripe.Event;

  try {
    const stripe = getStripe();
    const rawBody = await req.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Assinatura inválida";
    console.error("WEBHOOK 400 constructEvent:", {
      message,
      secretPrefix: webhookSecret.slice(0, 10),
    });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const db = getAdminDb();

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const empresaId =
          session.metadata?.empresaId || session.client_reference_id;
        const nome = session.metadata?.nome;
        const email = session.metadata?.email || session.customer_email;
        const customerId =
          typeof session.customer === "string"
            ? session.customer
            : session.customer?.id;

        console.log("WEBHOOK checkout.session.completed:", {
          empresaId,
          nome,
          email,
          customerId,
        });

        if (empresaId) {
          await db
            .collection("empresas")
            .doc(empresaId)
            .set(
              {
                ...(nome ? { nome } : {}),
                ...(email ? { email } : {}),
                statusAssinatura: "trial_ou_ativa",
                stripeCustomerId: customerId ?? null,
                atualizadoEm: new Date().toISOString(),
              },
              { merge: true }
            );
          console.log("FIRESTORE GRAVADO em empresas/" + empresaId);
        } else {
          console.warn("WEBHOOK sem empresaId na sessão:", session.id);
        }
        break;
      }

      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId =
          typeof invoice.customer === "string"
            ? invoice.customer
            : invoice.customer?.id;

        if (customerId) {
          const snap = await db
            .collection("empresas")
            .where("stripeCustomerId", "==", customerId)
            .get();

          for (const doc of snap.docs) {
            await doc.ref.set(
              {
                statusAssinatura: "ativa",
                atualizadoEm: new Date().toISOString(),
              },
              { merge: true }
            );
          }
        }
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId =
          typeof invoice.customer === "string"
            ? invoice.customer
            : invoice.customer?.id;

        if (customerId) {
          const snap = await db
            .collection("empresas")
            .where("stripeCustomerId", "==", customerId)
            .get();

          for (const doc of snap.docs) {
            await doc.ref.set(
              {
                statusAssinatura: "inadimplente",
                atualizadoEm: new Date().toISOString(),
              },
              { merge: true }
            );
          }
        }
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId =
          typeof subscription.customer === "string"
            ? subscription.customer
            : subscription.customer?.id;

        if (customerId) {
          const snap = await db
            .collection("empresas")
            .where("stripeCustomerId", "==", customerId)
            .get();

          for (const doc of snap.docs) {
            await doc.ref.set(
              {
                statusAssinatura: "cancelada",
                atualizadoEm: new Date().toISOString(),
              },
              { merge: true }
            );
          }
        }
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (err) {
    console.error("Erro ao processar webhook do Stripe:", err);
    const message =
      err instanceof Error ? err.message : "Erro ao processar webhook";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}