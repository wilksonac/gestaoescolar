import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getTodayBrazilIso,
  normalizeInvoiceStatus,
  normalizePaymentMethod,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import { getClientIp, recordAuditLog } from "@/lib/security";

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; invoiceId: string }> }
) {
  try {
    const { id: schoolId, invoiceId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "financeiro",
      requiredPermission: "financeiro",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.invoice.findFirst({
      where: { id: invoiceId, schoolId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Cobrança não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const nextStatus =
      body.status !== undefined
        ? normalizeInvoiceStatus(body.status)
        : normalizeInvoiceStatus(existing.status);

    let formaPagamento = existing.formaPagamento;
    let pagoEm = existing.pagoEm;

    let observacaoUpdate: string | null | undefined = undefined;

    if (nextStatus === "pago") {
      const todayIso = getTodayBrazilIso();
      formaPagamento =
        normalizePaymentMethod(body.formaPagamento) ??
        normalizePaymentMethod(existing.formaPagamento) ??
        "dinheiro";
      const resolvedPagoEm =
        typeof body.pagoEm === "string" && body.pagoEm.trim()
          ? body.pagoEm.trim()
          : existing.pagoEm ?? todayIso;

      if (!/^\d{4}-\d{2}-\d{2}$/.test(resolvedPagoEm)) {
        return NextResponse.json(
          { error: "Data de pagamento inválida. Utilize o formato AAAA-MM-DD." },
          { status: 400 }
        );
      }
      if (resolvedPagoEm > todayIso) {
        return NextResponse.json(
          { error: "A data do pagamento não pode ser futura." },
          { status: 400 }
        );
      }
      pagoEm = resolvedPagoEm;
      if (existing.status !== "pago" && body.observacao === undefined) {
        observacaoUpdate = `Baixa confirmada por ${access.user.nome} em ${resolvedPagoEm}`;
      }
    } else if (nextStatus === "pendente" || nextStatus === "atrasado") {
      formaPagamento = null;
      pagoEm = null;
      if (existing.status === "pago" && body.observacao === undefined) {
        observacaoUpdate = `Estornado por ${access.user.nome} em ${getTodayBrazilIso()}`;
      }
    }

    const valor =
      typeof body.valor === "number" && body.valor > 0
        ? body.valor
        : existing.valor;
    const desconto =
      typeof body.desconto === "number" && body.desconto >= 0
        ? body.desconto
        : existing.desconto;
    if (desconto > valor) {
      return NextResponse.json(
        { error: "O desconto não pode ser maior que o valor da cobrança." },
        { status: 400 }
      );
    }
    const valorFinal = Math.max(0, Math.round((valor - desconto) * 100) / 100);

    const updated = await prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: nextStatus,
        formaPagamento,
        pagoEm,
        valor,
        desconto,
        valorFinal,
        vencimento:
          typeof body.vencimento === "string" && body.vencimento.trim()
            ? body.vencimento.trim()
            : existing.vencimento,
        observacao:
          body.observacao !== undefined
            ? typeof body.observacao === "string" && body.observacao.trim()
              ? body.observacao.trim()
              : null
            : observacaoUpdate !== undefined
            ? observacaoUpdate
            : existing.observacao,
      },
    });

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "invoice.update",
      resource: "invoice",
      resourceId: invoiceId,
      details: { status: nextStatus, valorFinal },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ invoice: updated });
  } catch (error) {
    console.error("PATCH /api/schools/[id]/invoices/[invoiceId] error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar cobrança." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; invoiceId: string }> }
) {
  try {
    const { id: schoolId, invoiceId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "financeiro",
      requiredPermission: "financeiro",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.invoice.findFirst({
      where: { id: invoiceId, schoolId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Cobrança não encontrada." },
        { status: 404 }
      );
    }

    await prisma.invoice.delete({ where: { id: invoiceId } });
    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "invoice.delete",
      resource: "invoice",
      resourceId: invoiceId,
      details: { valorFinal: existing.valorFinal },
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/schools/[id]/invoices/[invoiceId] error:", error);
    return NextResponse.json(
      { error: "Erro ao excluir cobrança." },
      { status: 500 }
    );
  }
}
