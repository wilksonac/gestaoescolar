import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  calculateOverdueCharges,
  computeWhatsappDueRule,
  ensureSeedAcademicData,
  generatePixPayload,
  getTodayBrazilIso,
  normalizeInvoiceStatus,
  renderWhatsappTemplate,
  syncOverdueInvoices,
  WhatsappDeliveryStatus,
  WhatsappLogRecord,
  WhatsappQueueItem,
  WhatsappRuleRecord,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import { checkRateLimit, getClientIp, recordAuditLog } from "@/lib/security";
import {
  getActiveWhatsappProvider,
  sendWhatsappMessage,
} from "@/lib/whatsappProvider";
import { isValidPhoneBR } from "@/lib/masks";

function normalizeDeliveryStatus(val: string): WhatsappDeliveryStatus {
  if (val === "lido" || val === "falha") return val;
  return "entregue";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "whatsapp",
      requiredPermission: "whatsapp",
    });
    if ("error" in access) return access.error;
    const { school } = access;

    await ensureSeedAcademicData(schoolId);
    await syncOverdueInvoices(schoolId);

    const [rulesRows, logsRows, openInvoices, totalInvoicesCount] = await Promise.all([
      prisma.whatsappRule.findMany({
        where: { schoolId },
        orderBy: { diasOffset: "asc" },
      }),
      prisma.whatsappLog.findMany({
        where: { schoolId },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
      prisma.invoice.findMany({
        where: {
          schoolId,
          status: { in: ["atrasado", "pendente"] },
        },
        include: {
          student: {
            select: {
              nome: true,
              guardianName: true,
              guardianPhone: true,
              sameFinancialGuardian: true,
              financialGuardianName: true,
              financialGuardianPhone: true,
              classroom: { select: { nome: true } },
            },
          },
        },
        orderBy: [{ status: "asc" }, { vencimento: "asc" }],
      }),
      prisma.invoice.count({
        where: { schoolId, status: { not: "cancelado" } },
      }),
    ]);

    const rules: WhatsappRuleRecord[] = rulesRows.map((r) => ({
      id: r.id,
      schoolId: r.schoolId,
      code: r.code,
      titulo: r.titulo,
      ativo: r.ativo,
      diasOffset: r.diasOffset,
      template: r.template,
      categoria: r.categoria,
    }));

    const ruleByCode = new Map(rules.map((r) => [r.code, r]));

    const todayIso = getTodayBrazilIso();
    const queue: WhatsappQueueItem[] = openInvoices
      .filter((inv) => {
        const phone =
          !inv.student.sameFinancialGuardian && inv.student.financialGuardianPhone
            ? inv.student.financialGuardianPhone
            : inv.student.guardianPhone;
        return isValidPhoneBR(phone);
      })
      .map((inv) => {
      const recipientName =
        !inv.student.sameFinancialGuardian && inv.student.financialGuardianName
          ? inv.student.financialGuardianName
          : inv.student.guardianName;
      const phone =
        !inv.student.sameFinancialGuardian && inv.student.financialGuardianPhone
          ? inv.student.financialGuardianPhone
          : inv.student.guardianPhone;
      const invoiceStatus = normalizeInvoiceStatus(inv.status);
      const dueRule = computeWhatsappDueRule(inv.vencimento, todayIso);
      const charges = calculateOverdueCharges(
        inv.valorFinal,
        inv.vencimento,
        invoiceStatus,
        todayIso
      );
      const rule =
        ruleByCode.get(dueRule.templateCode) ?? rules[0] ?? {
          template:
            "Olá {{responsavel}}, lembrete da mensalidade de {{aluno}} ({{valor}}).",
        };

      return {
        invoiceId: inv.id,
        studentName: inv.student.nome,
        classroomName: inv.student.classroom?.nome ?? null,
        recipientName,
        phone,
        descricao: inv.descricao,
        valorFinal: charges.valorAtualizado,
        vencimento: inv.vencimento,
        invoiceStatus,
        recommendedRuleCode: dueRule.displayCode,
        previewMessage: renderWhatsappTemplate(rule.template, {
          responsavel: recipientName,
          aluno: inv.student.nome,
          valor: charges.valorAtualizado,
          vencimento: inv.vencimento,
        }),
        pixCopiaECola:
          invoiceStatus === "atrasado" && charges.valorAtualizado > inv.valorFinal
            ? generatePixPayload({
                schoolName: school.nome,
                valorFinal: charges.valorAtualizado,
                competencia: inv.competencia,
                txid: `ATR${inv.id.slice(-8).toUpperCase()}`,
              })
            : inv.pixCopiaECola,
      };
    });

    const logs: WhatsappLogRecord[] = logsRows.map((l) => ({
      id: l.id,
      schoolId: l.schoolId,
      invoiceId: l.invoiceId,
      studentName: l.studentName,
      recipientName: l.recipientName,
      phone: l.phone,
      ruleCode: l.ruleCode,
      message: l.message,
      status: normalizeDeliveryStatus(l.status),
      createdAt: l.createdAt.toISOString(),
    }));

    const usedThisMonth = logs.length;
    const readCount = logs.filter((l) => l.status === "lido").length;
    const readRatePct =
      usedThisMonth > 0 ? Math.round((readCount / usedThisMonth) * 100) : 0;
    const estimatedMetaCostBRL = Math.round(usedThisMonth * 0.035 * 100) / 100;

    return NextResponse.json({
      rules,
      queue,
      logs,
      quota: {
        limit: school.whatsappQuota,
        usedThisMonth,
        readRatePct,
        estimatedMetaCostBRL,
      },
      totalInvoicesCount,
      providerMode: getActiveWhatsappProvider(),
    });
  } catch (error) {
    console.error("GET /api/schools/[id]/whatsapp error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar régua WhatsApp." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "whatsapp",
      requiredPermission: "whatsapp",
    });
    if ("error" in access) return access.error;
    const { school } = access;

    const rl = checkRateLimit(`whatsapp:${schoolId}`, 20, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Limite de disparos por minuto atingido. Aguarde." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const usedThisMonth = await prisma.whatsappLog.count({
      where: { schoolId },
    });

    const body = await request.json();
    const action = body.action === "send_batch" ? "send_batch" : "send_one";

    if (action === "send_one" && usedThisMonth + 1 > school.whatsappQuota) {
      return NextResponse.json(
        {
          error: `Cota mensal de WhatsApp atingida (${usedThisMonth}/${school.whatsappQuota}). Amplie o limite em /admin.`,
        },
        { status: 403 }
      );
    }

    const rules = await prisma.whatsappRule.findMany({ where: { schoolId } });
    const ruleByCode = new Map(rules.map((r) => [r.code, r]));

    if (action === "send_one") {
      const invoiceId =
        typeof body.invoiceId === "string" ? body.invoiceId.trim() : "";
      if (!invoiceId) {
        return NextResponse.json(
          { error: "Cobrança é obrigatória para disparo." },
          { status: 400 }
        );
      }

      const inv = await prisma.invoice.findFirst({
        where: { id: invoiceId, schoolId },
        include: {
          student: {
            select: {
              nome: true,
              guardianName: true,
              guardianPhone: true,
              sameFinancialGuardian: true,
              financialGuardianName: true,
              financialGuardianPhone: true,
            },
          },
        },
      });
      if (!inv) {
        return NextResponse.json(
          { error: "Cobrança não encontrada." },
          { status: 404 }
        );
      }

      const recipientName =
        !inv.student.sameFinancialGuardian && inv.student.financialGuardianName
          ? inv.student.financialGuardianName
          : inv.student.guardianName;
      const phone =
        !inv.student.sameFinancialGuardian && inv.student.financialGuardianPhone
          ? inv.student.financialGuardianPhone
          : inv.student.guardianPhone;
      const ruleCode =
        typeof body.ruleCode === "string" && body.ruleCode.trim()
          ? body.ruleCode.trim()
          : inv.status === "atrasado"
          ? "D+3"
          : "D-3";
      const rule = ruleByCode.get(ruleCode) ?? rules[0];

      const message = renderWhatsappTemplate(
        rule?.template ??
          "Olá {{responsavel}}, lembrete da mensalidade de {{aluno}} ({{valor}}).",
        {
          responsavel: recipientName,
          aluno: inv.student.nome,
          valor: inv.valorFinal,
          vencimento: inv.vencimento,
        }
      );

      const sendResult = await sendWhatsappMessage({ phone, message });

      const created = await prisma.whatsappLog.create({
        data: {
          schoolId,
          invoiceId: inv.id,
          studentName: inv.student.nome,
          recipientName,
          phone,
          ruleCode,
          message,
          status: sendResult.status,
        },
      });

      return NextResponse.json(
        {
          log: created,
          sentCount: sendResult.ok ? 1 : 0,
          provider: sendResult.provider,
          error: sendResult.error,
        },
        { status: sendResult.ok ? 201 : 502 }
      );
    }

    // send_batch
    const openInvoices = await prisma.invoice.findMany({
      where: {
        schoolId,
        status: { in: ["atrasado", "pendente"] },
      },
      include: {
        student: {
          select: {
            nome: true,
            guardianName: true,
            guardianPhone: true,
            sameFinancialGuardian: true,
            financialGuardianName: true,
            financialGuardianPhone: true,
          },
        },
      },
    });

    if (openInvoices.length === 0) {
      return NextResponse.json({
        sentCount: 0,
        message: "Não há cobranças em aberto na fila para disparo.",
      });
    }

    const remainingQuota = Math.max(0, school.whatsappQuota - usedThisMonth);
    if (remainingQuota === 0) {
      return NextResponse.json(
        {
          error: `Cota mensal de WhatsApp atingida (${usedThisMonth}/${school.whatsappQuota}). Amplie o limite em /admin.`,
        },
        { status: 403 }
      );
    }
    const cappedInvoices = openInvoices.slice(0, remainingQuota);

    const batch = await Promise.all(
      cappedInvoices.map(async (inv) => {
        const recipientName =
          !inv.student.sameFinancialGuardian && inv.student.financialGuardianName
            ? inv.student.financialGuardianName
            : inv.student.guardianName;
        const phone =
          !inv.student.sameFinancialGuardian && inv.student.financialGuardianPhone
            ? inv.student.financialGuardianPhone
            : inv.student.guardianPhone;
        const ruleCode = inv.status === "atrasado" ? "D+3" : "D-3";
        const rule = ruleByCode.get(ruleCode) ?? rules[0];
        const message = renderWhatsappTemplate(
          rule?.template ??
            "Olá {{responsavel}}, lembrete da mensalidade de {{aluno}} ({{valor}}).",
          {
            responsavel: recipientName,
            aluno: inv.student.nome,
            valor: inv.valorFinal,
            vencimento: inv.vencimento,
          }
        );

        const sendResult = await sendWhatsappMessage({ phone, message });

        return {
          schoolId,
          invoiceId: inv.id,
          studentName: inv.student.nome,
          recipientName,
          phone,
          ruleCode,
          message,
          status: sendResult.status,
        };
      })
    );

    await prisma.whatsappLog.createMany({ data: batch });
    const deliveredCount = batch.filter((b) => b.status === "entregue").length;

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "whatsapp.send_batch",
      resource: "whatsapp",
      details: {
        sentCount: deliveredCount,
        failedCount: batch.length - deliveredCount,
        provider: getActiveWhatsappProvider(),
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(
      {
        sentCount: deliveredCount,
        failedCount: batch.length - deliveredCount,
        provider: getActiveWhatsappProvider(),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/schools/[id]/whatsapp error:", error);
    return NextResponse.json(
      { error: "Erro ao disparar mensagem WhatsApp." },
      { status: 500 }
    );
  }
}
