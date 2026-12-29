import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  calculateOverdueCharges,
  ensureSeedAcademicData,
  formatCompetenciaLabel,
  getTodayBrazilIso,
  syncOverdueInvoices,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredPermission: "dashboard",
    });
    if ("error" in access) return access.error;
    const { school } = access;

    await ensureSeedAcademicData(schoolId);
    await syncOverdueInvoices(schoolId);

    const [
      classrooms,
      activeStudentsCount,
      teachersCount,
      invoices,
      attendanceRecords,
      announcements,
      events,
      whatsappLogs,
      grades,
    ] = await Promise.all([
      prisma.classroom.findMany({
        where: { schoolId },
        include: {
          students: { where: { status: "ativo" }, select: { id: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.student.count({ where: { schoolId, status: "ativo" } }),
      prisma.teacher.count({ where: { schoolId, status: "ativo" } }),
      prisma.invoice.findMany({
        where: { schoolId, status: { not: "cancelado" } },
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
        orderBy: [{ competencia: "asc" }, { vencimento: "asc" }],
      }),
      prisma.attendanceRecord.findMany({
        where: { schoolId },
        select: { classroomId: true, status: true },
      }),
      prisma.announcement.findMany({
        where: { schoolId },
        include: {
          responses: { select: { readAt: true, authStatus: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
      prisma.calendarEvent.findMany({
        where: { schoolId },
        orderBy: { data: "asc" },
        take: 4,
      }),
      prisma.whatsappLog.findMany({
        where: { schoolId },
        select: { status: true, invoiceId: true },
      }),
      prisma.gradeRecord.findMany({
        where: { schoolId, bimestre: school.bimestreAtual },
        select: { media: true },
      }),
    ]);

    // 1. Occupancy & Classrooms summary
    const totalCapacity = classrooms.reduce((acc, c) => acc + c.capacidade, 0);
    const occupancyPct =
      totalCapacity > 0
        ? Math.round((activeStudentsCount / totalCapacity) * 100)
        : 0;

    // Attendance per classroom & overall
    const totalAtt = attendanceRecords.length;
    const presentOrJustified = attendanceRecords.filter(
      (a) => a.status === "presente" || a.status === "justificada"
    ).length;
    const overallFrequencyPct: number | null =
      totalAtt > 0 ? Math.round((presentOrJustified / totalAtt) * 1000) / 10 : null;

    const classroomAttMap = new Map<string, { total: number; ok: number }>();
    for (const a of attendanceRecords) {
      const entry = classroomAttMap.get(a.classroomId) ?? { total: 0, ok: 0 };
      entry.total += 1;
      if (a.status === "presente" || a.status === "justificada") entry.ok += 1;
      classroomAttMap.set(a.classroomId, entry);
    }

    const classroomsSummary = classrooms.slice(0, 4).map((c) => {
      const att = classroomAttMap.get(c.id);
      const freq: number | null =
        att && att.total > 0
          ? Math.round((att.ok / att.total) * 1000) / 10
          : null;
      return {
        id: c.id,
        nome: c.nome,
        turno: c.turno,
        alunos: c.students.length,
        capacidade: c.capacidade,
        frequencia: freq,
        docente:
          c.teachingModel === "polivalente"
            ? c.regentTeacherName || "Regente não definido"
            : "Múltiplos professores",
      };
    });

    // 2. Financial aggregation by competencia (latest month + chart)
    const byMonth = new Map<
      string,
      {
        recebido: number;
        pendente: number;
        atrasado: number;
        atrasadoOriginal: number;
        previstoBase: number;
      }
    >();
    const todayIso = getTodayBrazilIso();
    for (const inv of invoices) {
      const m = byMonth.get(inv.competencia) ?? {
        recebido: 0,
        pendente: 0,
        atrasado: 0,
        atrasadoOriginal: 0,
        previstoBase: 0,
      };
      if (inv.status !== "cancelado") {
        m.previstoBase += inv.valorFinal;
      }
      if (inv.status === "pago") m.recebido += inv.valorFinal;
      else if (inv.status === "atrasado") {
        const charges = calculateOverdueCharges(inv.valorFinal, inv.vencimento, "atrasado", todayIso);
        m.atrasado += charges.valorAtualizado;
        m.atrasadoOriginal += inv.valorFinal;
      } else if (inv.status === "pendente") m.pendente += inv.valorFinal;
      byMonth.set(inv.competencia, m);
    }

    const sortedMonths = Array.from(byMonth.keys()).sort();
    const monthlyRevenue = sortedMonths.slice(-6).map((comp) => {
      const m = byMonth.get(comp)!;
      const total = m.previstoBase;
      const emAberto = m.pendente + m.atrasado;
      const inadPct =
        total > 0 ? Math.round((m.atrasadoOriginal / total) * 1000) / 10 : 0;
      return {
        competencia: comp,
        month: formatCompetenciaLabel(comp).split("/")[0],
        recebido: m.recebido,
        pendente: emAberto,
        inadimplenciaPct: inadPct,
      };
    });

    const currentComp = todayIso.slice(0, 7);
    const monthsUpToCurrent = sortedMonths.filter((m) => m <= currentComp);
    const latestMonthKey =
      (byMonth.has(currentComp)
        ? currentComp
        : monthsUpToCurrent[monthsUpToCurrent.length - 1]) ??
      sortedMonths[sortedMonths.length - 1] ??
      currentComp;
    const latestStats = byMonth.get(latestMonthKey) ?? {
      recebido: 0,
      pendente: 0,
      atrasado: 0,
      atrasadoOriginal: 0,
      previstoBase: 0,
    };
    const latestPrevisto = latestStats.previstoBase;
    const latestRecebidoPct =
      latestPrevisto > 0
        ? Math.round((latestStats.recebido / latestPrevisto) * 1000) / 10
        : 0;

    // Total delinquency across ALL competencias using principal base so Recebido% + Inadimplencia% <= 100%
    const totalAtrasadoGeral = Array.from(byMonth.values()).reduce(
      (acc, m) => acc + m.atrasado,
      0
    );
    const totalAtrasadoOriginalGeral = Array.from(byMonth.values()).reduce(
      (acc, m) => acc + m.atrasadoOriginal,
      0
    );
    const totalPrevistoAteHoje = Array.from(byMonth.entries())
      .filter(([comp]) => comp <= currentComp)
      .reduce((acc, [, m]) => acc + m.previstoBase, 0);
    const latestInadimplenciaPct =
      totalPrevistoAteHoje > 0
        ? Math.round((totalAtrasadoOriginalGeral / totalPrevistoAteHoje) * 1000) / 10
        : latestPrevisto > 0
        ? Math.round((totalAtrasadoOriginalGeral / latestPrevisto) * 1000) / 10
        : 0;

    // Overdue & open invoices for quick Pix table
    const sentInvoiceIds = new Set(
      whatsappLogs.map((l) => l.invoiceId).filter((v): v is string => Boolean(v))
    );
    const delinquencyList = invoices
      .filter((i) => i.status === "atrasado" || i.status === "pendente")
      .slice(0, 5)
      .map((inv) => {
        const responsavel =
          !inv.student.sameFinancialGuardian && inv.student.financialGuardianName
            ? inv.student.financialGuardianName
            : inv.student.guardianName;
        const telefone =
          !inv.student.sameFinancialGuardian && inv.student.financialGuardianPhone
            ? inv.student.financialGuardianPhone
            : inv.student.guardianPhone;
        const charges = calculateOverdueCharges(
          inv.valorFinal,
          inv.vencimento,
          inv.status,
          todayIso
        );
        return {
          id: inv.id,
          responsavel,
          aluno: inv.student.nome,
          turma: inv.student.classroom?.nome ?? "Sem turma",
          valor:
            inv.status === "atrasado" ? charges.valorAtualizado : inv.valorFinal,
          vencimento: inv.vencimento,
          status: inv.status,
          alreadySentWhatsapp: sentInvoiceIds.has(inv.id),
          telefone,
        };
      });

    // 3. WhatsApp real stats
    const whatsappUsed = whatsappLogs.length;
    const whatsappRead = whatsappLogs.filter((l) => l.status === "lido").length;
    const whatsappReadRatePct =
      whatsappUsed > 0 ? Math.round((whatsappRead / whatsappUsed) * 100) : 0;
    const whatsappCostBRL = Math.round(whatsappUsed * 0.035 * 100) / 100;

    // 4. Recent Announcements with real read % (scoped to target classroom when set)
    const classroomActiveCountMap = new Map<string, number>();
    for (const c of classrooms) {
      classroomActiveCountMap.set(c.id, c.students.length);
    }
    const recentAnnouncements = announcements.map((a) => {
      const readCount = a.responses.filter((r) => r.readAt !== null).length;
      const currentScopeCount = a.targetClassroomId
        ? classroomActiveCountMap.get(a.targetClassroomId) ?? 0
        : activeStudentsCount;
      const hasFrozenSnapshot =
        a.responses.length > 0 &&
        (a.responses.some((r) => r.readAt === null) ||
          a.responses.length >= currentScopeCount);
      const scopedDest = hasFrozenSnapshot
        ? a.responses.length
        : currentScopeCount;
      const totalDest = Math.max(1, scopedDest);
      return {
        id: a.id,
        titulo: a.titulo,
        publico: a.targetClassroomName ?? "Todas as turmas",
        tipo: a.tipo,
        urgente: a.urgente,
        lidos: readCount,
        totalDestinatarios: scopedDest,
        pctLido:
          scopedDest > 0
            ? Math.min(100, Math.round((readCount / totalDest) * 100))
            : 0,
      };
    });

    // 5. Upcoming Events
    const monthNames = [
      "JAN",
      "FEV",
      "MAR",
      "ABR",
      "MAI",
      "JUN",
      "JUL",
      "AGO",
      "SET",
      "OUT",
      "NOV",
      "DEZ",
    ];
    const upcomingEvents = events.map((ev) => {
      const [, m, d] = ev.data.split("-");
      const mIdx = Number(m) - 1;
      return {
        id: ev.id,
        titulo: ev.titulo,
        data: ev.data,
        diaMes: d ?? "—",
        mesAbrev: mIdx >= 0 && mIdx < 12 ? monthNames[mIdx] : "MÊS",
        tipo: ev.tipo,
        detalhe: ev.detalhe || ev.horario || ev.publico,
      };
    });

    // 6. Real Dynamic Pending Actions
    const lowGradesCount = grades.filter(
      (g) => typeof g.media === "number" && g.media < 6.0
    ).length;
    const overdueCount = invoices.filter((i) => i.status === "atrasado").length;
    const pendingInvoicesCount = invoices.filter(
      (i) => i.status === "pendente"
    ).length;

    const pendingActions: {
      id: string;
      titulo: string;
      detalhe: string;
      ctaLabel: string;
      targetModule: "whatsapp" | "financeiro" | "relatorios" | "alunos" | "professores" | "comunicados";
    }[] = [];

    if (overdueCount > 0 || pendingInvoicesCount > 0) {
      pendingActions.push({
        id: "act-fin",
        titulo: `${overdueCount} em atraso e ${pendingInvoicesCount} a vencer`,
        detalhe:
          "Avisos WhatsApp prontos para enviar 2ª via Pix aos responsáveis financeiros.",
        ctaLabel: "Abrir Avisos WhatsApp",
        targetModule: "whatsapp",
      });
    }
    if (lowGradesCount > 0) {
      pendingActions.push({
        id: "act-grades",
        titulo: `${lowGradesCount} ${
          lowGradesCount === 1 ? "nota" : "notas"
        } abaixo da média (6,0) no ${school.bimestreAtual}`,
        detalhe:
          "Acompanhe os alunos em ponto de atenção e emita boletins no painel de Relatórios.",
        ctaLabel: "Ver Relatórios",
        targetModule: "relatorios",
      });
    }
    pendingActions.push({
      id: "act-turmas",
      titulo: `${classrooms.length} ${
        classrooms.length === 1 ? "turma" : "turmas"
      } e ${teachersCount} ${
        teachersCount === 1 ? "professor ativo" : "professores ativos"
      }`,
      detalhe: `Ocupação das turmas em ${occupancyPct}% (${activeStudentsCount} de ${totalCapacity} vagas) • Plano: ${activeStudentsCount}/${school.studentLimit} alunos.`,
      ctaLabel: "Gerenciar Turmas",
      targetModule: "alunos",
    });
    if (announcements.length > 0) {
      pendingActions.push({
        id: "act-com",
        titulo: `${announcements.length} comunicados e autorizações ativos`,
        detalhe:
          "Acompanhe confirmações de leitura e assinaturas digitais das famílias.",
        ctaLabel: "Ver Comunicados",
        targetModule: "comunicados",
      });
    }

    return NextResponse.json({
      kpis: {
        activeStudentsCount,
        studentLimit: school.studentLimit,
        classroomsCount: classrooms.length,
        teachersCount,
        occupancyPct,
        latestCompetencia: formatCompetenciaLabel(latestMonthKey),
        latestRecebido: latestStats.recebido,
        latestPrevisto,
        latestRecebidoPct,
        latestAtrasado: Math.round(totalAtrasadoGeral * 100) / 100,
        latestEncargosAtraso:
          Math.round((totalAtrasadoGeral - totalAtrasadoOriginalGeral) * 100) / 100,
        latestInadimplenciaPct,
        overdueCount,
        overallFrequencyPct,
      },
      monthlyRevenue,
      whatsapp: {
        quota: school.whatsappQuota,
        used: whatsappUsed,
        readRatePct: whatsappReadRatePct,
        costBRL: whatsappCostBRL,
        queueCount: overdueCount + pendingInvoicesCount,
      },
      delinquencyList,
      pendingActions,
      recentAnnouncements,
      upcomingEvents,
      classroomsSummary,
    });
  } catch (error) {
    console.error("GET /api/schools/[id]/dashboard error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar dados do dashboard." },
      { status: 500 }
    );
  }
}
