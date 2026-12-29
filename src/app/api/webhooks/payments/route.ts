import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getTodayBrazilIso } from "@/lib/academic";
import { getClientIp, recordAuditLog } from "@/lib/security";

function verifyWebhookSecret(request: Request): boolean {
  const expected = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
  if (!expected) return false;

  const headerSecret =
    request.headers.get("x-webhook-secret")?.trim() ||
    request.headers.get("asaas-access-token")?.trim() ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    "";

  if (!headerSecret) return false;

  const a = Buffer.from(headerSecret);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function mapPaymentMethod(raw: unknown): "pix" | "boleto" | "cartao" | "dinheiro" {
  const val = typeof raw === "string" ? raw.toLowerCase() : "";
  if (val.includes("boleto")) return "boleto";
  if (val.includes("card") || val.includes("cartao") || val.includes("credit")) {
    return "cartao";
  }
  if (val.includes("cash") || val.includes("dinheiro")) return "dinheiro";
  return "pix";
}

/**
 * Payment gateway webhook (Asaas, Mercado Pago, Cora or generic Pix provider).
 * Requires PAYMENT_WEBHOOK_SECRET in environment variables.
 */
export async function POST(request: Request) {
  try {
    if (!verifyWebhookSecret(request)) {
      return NextResponse.json(
        { error: "Webhook não autorizado ou PAYMENT_WEBHOOK_SECRET não configurado." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
    }

    // Compatible with Asaas ({ event, payment: { externalReference, billingType, paymentDate } })
    // and generic payloads ({ event, invoiceId, paymentMethod, paidAt })
    const event = String(body.event ?? body.action ?? "PAYMENT_CONFIRMED").toUpperCase();
    const isPaidEvent =
      event.includes("RECEIVED") ||
      event.includes("CONFIRMED") ||
      event.includes("PAID") ||
      event.includes("APPROVED");

    if (!isPaidEvent) {
      return NextResponse.json({ received: true, ignoredEvent: event });
    }

    const paymentObj =
      body.payment && typeof body.payment === "object" ? body.payment : body;
    const invoiceId = String(
      paymentObj.externalReference ?? paymentObj.invoiceId ?? ""
    ).trim();

    if (!invoiceId) {
      return NextResponse.json(
        { error: "Identificador da cobrança (invoiceId / externalReference) ausente." },
        { status: 400 }
      );
    }

    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      select: { id: true, schoolId: true, status: true },
    });
    if (!invoice) {
      return NextResponse.json(
        { error: "Cobrança não encontrada." },
        { status: 404 }
      );
    }

    const pagoEm =
      typeof paymentObj.paymentDate === "string" && paymentObj.paymentDate.trim()
        ? paymentObj.paymentDate.trim().slice(0, 10)
        : typeof paymentObj.paidAt === "string" && paymentObj.paidAt.trim()
        ? paymentObj.paidAt.trim().slice(0, 10)
        : getTodayBrazilIso();

    const formaPagamento = mapPaymentMethod(
      paymentObj.billingType ?? paymentObj.paymentMethod
    );

    if (invoice.status !== "pago") {
      await prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          status: "pago",
          formaPagamento,
          pagoEm,
          observacao: `Baixa automática via webhook (${event})`,
        },
      });

      await recordAuditLog({
        schoolId: invoice.schoolId,
        userId: null,
        action: "invoice.webhook_paid",
        resource: "invoice",
        resourceId: invoice.id,
        details: { event, formaPagamento, pagoEm },
        ipAddress: getClientIp(request),
      });
    }

    return NextResponse.json({
      received: true,
      invoiceId: invoice.id,
      status: "pago",
      formaPagamento,
      pagoEm,
    });
  } catch (error) {
    console.error("POST /api/webhooks/payments error:", error);
    return NextResponse.json(
      { error: "Erro ao processar webhook de pagamento." },
      { status: 500 }
    );
  }
}
