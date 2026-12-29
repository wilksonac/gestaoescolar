import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  calculateOverdueCharges,
  ensureSeedAcademicData,
  formatCompetenciaLabel,
  generatePixPayload,
  getDefaultTuitionByStage,
  getTodayBrazilIso,
  InvoiceRecord,
  normalizeInvoiceStatus,
  normalizePaymentMethod,
  syncOverdueInvoices,
} from "@/lib/academic";
import {
  requireSchoolAccess,
  resolveRequestedGuardianStudentId,
} from "@/lib/auth";
import {
  checkRateLimit,
  clampString,
  getClientIp,
  recordAuditLog,
} from "@/lib/security";

function serializeInvoice(row: {
  id: string;
  schoolId: string;
  studentId: string;
  competencia: string;
  descricao: string;
  valor: number;
  desconto: number;
  valorFinal: number;
  vencimento: string;
  status: string;
  formaPagamento: string | null;
  pagoEm: string | null;
  pixCopiaECola: string | null;
  observacao: string | null;
  createdAt: Date;
  student: {
    nome: string;
    matricula: string;
    guardianName: string;
    guardianPhone: string;
    sameFinancialGuardian: boolean;
    financialGuardianName: string | null;
    financialGuardianCpf: string | null;
    financialGuardianPhone: string | null;
    classroom: { nome: string } | null;
  };
}, schoolName?: string): InvoiceRecord {
  const useSame = row.student.sameFinancialGuardian;
  const todayIso = getTodayBrazilIso();
  const normalizedStatus = normalizeInvoiceStatus(row.status);
  const effectiveStatus =
    normalizedStatus === "pendente" && row.vencimento < todayIso
      ? "atrasado"
      : normalizedStatus;
  const charges = calculateOverdueCharges(
    row.valorFinal,
    row.vencimento,
    effectiveStatus,
    todayIso
  );
  return {
    id: row.id,
    schoolId: row.schoolId,
    studentId: row.studentId,
    studentName: row.student.nome,
    studentMatricula: row.student.matricula,
    classroomName: row.student.classroom?.nome ?? null,
    financialGuardianName:
      !useSame && row.student.financialGuardianName
        ? row.student.financialGuardianName
        : row.student.guardianName,
    financialGuardianCpf: !useSame ? row.student.financialGuardianCpf : null,
    financialGuardianPhone:
      !useSame && row.student.financialGuardianPhone
        ? row.student.financialGuardianPhone
        : row.student.guardianPhone,
    competencia: row.competencia,
    descricao: row.descricao,
    valor: row.valor,
    desconto: row.desconto,
    valorFinal: row.valorFinal,
    vencimento: row.vencimento,
    status: effectiveStatus,
    formaPagamento: normalizePaymentMethod(row.formaPagamento),
    pagoEm: row.pagoEm,
    pixCopiaECola:
      effectiveStatus === "atrasado" &&
      charges.valorAtualizado > row.valorFinal &&
      schoolName
        ? generatePixPayload({
            schoolName,
            valorFinal: charges.valorAtualizado,
            competencia: row.competencia,
            txid: `ATR${row.id.slice(-8).toUpperCase()}`,
          })
        : row.pixCopiaECola,
    observacao: row.observacao,
    daysOverdue: charges.daysOverdue,
    multa: charges.multa,
    juros: charges.juros,
    valorAtualizado: charges.valorAtualizado,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao", "responsavel"],
      requiredFeature: "financeiro",
      requiredPermission: "financeiro",
    });
    if ("error" in access) return access.error;

    await ensureSeedAcademicData(schoolId);
    await syncOverdueInvoices(schoolId);

    const { searchParams } = new URL(request.url);
    const requestedCompetencia = searchParams.get("competencia")?.trim() || "";
    // Enforce family-scoped studentId for responsavel (supports multiple children, prevents IDOR)
    const studentIdFilter =
      access.user.role === "responsavel"
        ? await resolveRequestedGuardianStudentId(
            schoolId,
            access.user,
            searchParams.get("studentId")
          )
        : searchParams.get("studentId")?.trim() || null;

    const distinctMonths = await prisma.invoice.findMany({
      where: {
        schoolId,
        ...(studentIdFilter ? { studentId: studentIdFilter } : {}),
      },
      select: { competencia: true },
      distinct: ["competencia"],
      orderBy: { competencia: "desc" },
    });

    const competencias = distinctMonths.map((m) => m.competencia);
    const activeCompetencia =
      requestedCompetencia && requestedCompetencia !== "todas"
        ? requestedCompetencia
        : competencias[0] ?? "2026-12";

    const rows = await prisma.invoice.findMany({
      where: {
        schoolId,
        ...(studentIdFilter ? { studentId: studentIdFilter } : {}),
        ...(requestedCompetencia === "todas" || studentIdFilter
          ? requestedCompetencia && requestedCompetencia !== "todas"
            ? { competencia: requestedCompetencia }
            : {}
          : { competencia: activeCompetencia }),
      },
      include: {
        student: {
          select: {
            nome: true,
            matricula: true,
            guardianName: true,
            guardianPhone: true,
            sameFinancialGuardian: true,
            financialGuardianName: true,
            financialGuardianCpf: true,
            financialGuardianPhone: true,
            classroom: { select: { nome: true } },
          },
        },
      },
      orderBy: [{ status: "asc" }, { vencimento: "asc" }],
    });

    const invoices = rows.map((r) => serializeInvoice(r, access.school.nome));

    // Compute KPIs (ignoring cancelado for totals)
    const activeInvoices = invoices.filter((i) => i.status !== "cancelado");
    const totalPrevisto = activeInvoices.reduce((acc, i) => acc + i.valorFinal, 0);
    const paidInvoices = activeInvoices.filter((i) => i.status === "pago");
    const overdueInvoices = activeInvoices.filter((i) => i.status === "atrasado");
    const pendingInvoices = activeInvoices.filter((i) => i.status === "pendente");

    const totalRecebido = paidInvoices.reduce((acc, i) => acc + i.valorFinal, 0);
    const totalAtrasado = overdueInvoices.reduce(
      (acc, i) => acc + (i.valorAtualizado ?? i.valorFinal),
      0
    );
    const totalAtrasadoOriginal = overdueInvoices.reduce(
      (acc, i) => acc + i.valorFinal,
      0
    );
    const totalEncargosAtraso =
      Math.round((totalAtrasado - totalAtrasadoOriginal) * 100) / 100;
    const totalPendente = pendingInvoices.reduce((acc, i) => acc + i.valorFinal, 0);

    const inadimplenciaPct =
      totalPrevisto > 0
        ? Math.round((totalAtrasadoOriginal / totalPrevisto) * 1000) / 10
        : 0;
    const recebidoPct =
      totalPrevisto > 0
        ? Math.round((totalRecebido / totalPrevisto) * 1000) / 10
        : 0;

    return NextResponse.json({
      competencia: requestedCompetencia === "todas" ? "todas" : activeCompetencia,
      competencias,
      kpis: {
        totalPrevisto,
        totalRecebido,
        totalAtrasado,
        totalEncargosAtraso,
        totalPendente,
        inadimplenciaPct,
        recebidoPct,
        countTotal: activeInvoices.length,
        countPago: paidInvoices.length,
        countAtrasado: overdueInvoices.length,
        countPendente: pendingInvoices.length,
      },
      invoices,
    });
  } catch (error) {
    console.error("GET /api/schools/[id]/invoices error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar cobranças financeiras." },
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
      requiredFeature: "financeiro",
      requiredPermission: "financeiro",
    });
    if ("error" in access) return access.error;
    const { school } = access;

    const rl = checkRateLimit(`invoices:post:${access.user.id}`, 30, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas cobranças geradas em pouco tempo. Aguarde." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const body = await request.json();

    // MODE 1: Batch generation (1 month or multi-month carnê, optionally filtered by etapa)
    if (body.mode === "batch") {
      const competencia =
        typeof body.competencia === "string" && /^\d{4}-\d{2}$/.test(body.competencia.trim())
          ? body.competencia.trim()
          : "";
      const vencimento =
        typeof body.vencimento === "string" && body.vencimento.trim()
          ? body.vencimento.trim()
          : competencia
          ? `${competencia}-10`
          : "";

      if (!competencia || !vencimento) {
        return NextResponse.json(
          { error: "Competência (AAAA-MM) e data de vencimento são obrigatórias." },
          { status: 400 }
        );
      }

      const monthsCount =
        typeof body.monthsCount === "number" && body.monthsCount >= 1
          ? Math.min(12, Math.round(body.monthsCount))
          : 1;

      const etapaFilter =
        body.etapa === "infantil" ||
        body.etapa === "fund1" ||
        body.etapa === "fund2" ||
        body.etapa === "medio"
          ? body.etapa
          : null;

      const useFixedValor =
        typeof body.valorFixo === "number" && body.valorFixo > 0
          ? body.valorFixo
          : null;

      // Build list of target competencias (YYYY-MM) and corresponding due dates
      const [startYear, startMonth] = competencia.split("-").map(Number);
      const dueDay = Math.min(28, Math.max(1, Number(vencimento.split("-")[2]) || 10));
      const targetMonths: Array<{ comp: string; due: string }> = [];
      for (let m = 0; m < monthsCount; m++) {
        const d = new Date(startYear, startMonth - 1 + m, 1);
        const y = d.getFullYear();
        const mo = String(d.getMonth() + 1).padStart(2, "0");
        const comp = `${y}-${mo}`;
        const due =
          m === 0 ? vencimento : `${y}-${mo}-${String(dueDay).padStart(2, "0")}`;
        targetMonths.push({ comp, due });
      }

      const targetCompList = targetMonths.map((t) => t.comp);

      const [activeStudents, existingInvoices] = await Promise.all([
        prisma.student.findMany({
          where: {
            schoolId,
            status: "ativo",
            ...(etapaFilter ? { classroom: { etapa: etapaFilter } } : {}),
          },
          include: { classroom: { select: { etapa: true } } },
        }),
        prisma.invoice.findMany({
          where: {
            schoolId,
            competencia: { in: targetCompList },
            status: { not: "cancelado" },
          },
          select: { studentId: true, competencia: true },
        }),
      ]);

      const alreadyBilled = new Set(
        existingInvoices.map((e) => `${e.studentId}::${e.competencia}`)
      );

      const batchData: Array<{
        schoolId: string;
        studentId: string;
        competencia: string;
        descricao: string;
        valor: number;
        desconto: number;
        valorFinal: number;
        vencimento: string;
        status: string;
        formaPagamento: null;
        pagoEm: null;
        pixCopiaECola: string;
        observacao: null;
      }> = [];

      for (const { comp, due } of targetMonths) {
        const compLabel = formatCompetenciaLabel(comp);
        activeStudents.forEach((student, idx) => {
          if (alreadyBilled.has(`${student.id}::${comp}`)) return;
          const valor =
            useFixedValor ?? getDefaultTuitionByStage(student.classroom?.etapa);
          const txid = `LOT${comp.replace("-", "")}${String(idx + 1).padStart(3, "0")}`;
          batchData.push({
            schoolId,
            studentId: student.id,
            competencia: comp,
            descricao: `Mensalidade ${compLabel}`,
            valor,
            desconto: 0,
            valorFinal: valor,
            vencimento: due,
            status: "pendente",
            formaPagamento: null,
            pagoEm: null,
            pixCopiaECola: generatePixPayload({
              schoolName: school.nome,
              valorFinal: valor,
              competencia: comp,
              txid,
            }),
            observacao: null,
          });
        });
      }

      if (batchData.length === 0) {
        return NextResponse.json(
          {
            createdCount: 0,
            message: `Todos os alunos elegíveis já possuem mensalidade gerada para o período selecionado.`,
          },
          { status: 200 }
        );
      }

      await prisma.invoice.createMany({ data: batchData });

      await recordAuditLog({
        schoolId,
        userId: access.user.id,
        action: "invoice.batch_create",
        resource: "invoice",
        details: {
          competencia,
          monthsCount,
          etapa: etapaFilter ?? "todas",
          count: batchData.length,
        },
        ipAddress: getClientIp(request),
      });

      return NextResponse.json(
        {
          createdCount: batchData.length,
          competencia,
          monthsCount,
        },
        { status: 201 }
      );
    }

    // MODE 2: Single invoice creation
    const studentId = clampString(body.studentId, 80);
    const descricao = clampString(body.descricao, 200);
    const competencia =
      typeof body.competencia === "string" && /^\d{4}-\d{2}$/.test(body.competencia.trim())
        ? body.competencia.trim()
        : "2026-12";
    const vencimento =
      typeof body.vencimento === "string" && body.vencimento.trim()
        ? body.vencimento.trim().slice(0, 20)
        : `${competencia}-10`;
    const valor = Number(body.valor);
    const desconto = Math.max(0, Number(body.desconto) || 0);

    if (!studentId || !descricao || Number.isNaN(valor) || valor <= 0) {
      return NextResponse.json(
        { error: "Aluno, descrição e valor positivo são obrigatórios." },
        { status: 400 }
      );
    }
    if (desconto > valor) {
      return NextResponse.json(
        { error: "O desconto não pode ser maior que o valor da cobrança." },
        { status: 400 }
      );
    }

    const student = await prisma.student.findFirst({
      where: { id: studentId, schoolId },
      select: { id: true },
    });
    if (!student) {
      return NextResponse.json(
        { error: "Aluno não encontrado nesta escola." },
        { status: 404 }
      );
    }

    const valorFinal = Math.max(0, Math.round((valor - desconto) * 100) / 100);
    const txid = `AVU${Date.now().toString(36).toUpperCase().slice(-8)}`;

    const created = await prisma.invoice.create({
      data: {
        schoolId,
        studentId,
        competencia,
        descricao,
        valor,
        desconto,
        valorFinal,
        vencimento,
        status: normalizeInvoiceStatus(body.status ?? "pendente"),
        formaPagamento: null,
        pagoEm: null,
        pixCopiaECola: generatePixPayload({
          schoolName: school.nome,
          valorFinal,
          competencia,
          txid,
        }),
        observacao:
          typeof body.observacao === "string" && body.observacao.trim()
            ? body.observacao.trim()
            : null,
      },
      include: {
        student: {
          select: {
            nome: true,
            matricula: true,
            guardianName: true,
            guardianPhone: true,
            sameFinancialGuardian: true,
            financialGuardianName: true,
            financialGuardianCpf: true,
            financialGuardianPhone: true,
            classroom: { select: { nome: true } },
          },
        },
      },
    });

    return NextResponse.json(
      { invoice: serializeInvoice(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/schools/[id]/invoices error:", error);
    return NextResponse.json(
      { error: "Erro ao gerar cobrança." },
      { status: 500 }
    );
  }
}
