import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ensureSeedAcademicData,
  normalizeStudentStatus,
  serializeStudent,
  syncSchoolActiveStudentsCount,
} from "@/lib/academic";
import {
  provisionUserAccount,
  requireSchoolAccess,
  resolveGuardianStudentIds,
} from "@/lib/auth";
import { clampString, getClientIp, recordAuditLog } from "@/lib/security";
import { formatPhoneBR, isValidPhoneBR } from "@/lib/masks";

async function generateMatricula(schoolId: string, anoLetivo: string): Promise<string> {
  const count = await prisma.student.count({ where: { schoolId } });
  let seq = count + 1;
  while (true) {
    const candidate = `${anoLetivo}-${String(seq).padStart(4, "0")}`;
    const exists = await prisma.student.findUnique({
      where: { schoolId_matricula: { schoolId, matricula: candidate } },
      select: { id: true },
    });
    if (!exists) return candidate;
    seq += 1;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      requiredPermission: ["alunos", "financeiro", "relatorios", "comunicados"],
    });
    if ("error" in access) return access.error;

    await ensureSeedAcademicData(schoolId);

    // Responsavel can view all their own linked children (supports multi-child families, prevents IDOR)
    let whereClause: { schoolId: string; id?: { in: string[] } } = { schoolId };
    if (access.user.role === "responsavel") {
      const allowedIds = await resolveGuardianStudentIds(schoolId, access.user);
      whereClause = {
        schoolId,
        id: { in: allowedIds.length > 0 ? allowedIds : ["__none__"] },
      };
    }

    const students = await prisma.student.findMany({
      where: whereClause,
      include: {
        classroom: {
          select: {
            id: true,
            nome: true,
            serie: true,
            etapa: true,
            turno: true,
            teachingModel: true,
          },
        },
      },
      orderBy: [{ status: "asc" }, { nome: "asc" }],
    });

    const isProfessor = access.user.role === "professor";
    return NextResponse.json({
      students: students.map((row) => {
        const dto = serializeStudent(row);
        if (isProfessor) {
          return {
            ...dto,
            guardianName: "",
            guardianPhone: "",
            guardianEmail: null,
            financialGuardianName: null,
            financialGuardianCpf: null,
            financialGuardianPhone: null,
          };
        }
        return dto;
      }),
    });
  } catch (error) {
    console.error("GET /api/schools/[id]/students error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar alunos da escola." },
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
      requiredFeature: "academico",
      requiredPermission: "alunos",
    });
    if ("error" in access) return access.error;
    const { school } = access;

    const body = await request.json();
    const nome = clampString(body.nome, 140);
    const guardianName = clampString(body.guardianName, 140);
    const guardianPhoneRaw = clampString(body.guardianPhone, 40);
    const guardianPhone = formatPhoneBR(guardianPhoneRaw);
    const status = normalizeStudentStatus(body.status);

    if (!nome) {
      return NextResponse.json(
        { error: "O nome do aluno é obrigatório." },
        { status: 400 }
      );
    }
    if (!guardianName || !guardianPhoneRaw) {
      return NextResponse.json(
        { error: "Nome e WhatsApp do responsável pedagógico são obrigatórios." },
        { status: 400 }
      );
    }
    if (!isValidPhoneBR(guardianPhoneRaw)) {
      return NextResponse.json(
        { error: "WhatsApp do responsável inválido. Informe DDD + número (10 ou 11 dígitos)." },
        { status: 400 }
      );
    }

    const currentActiveCount = await prisma.student.count({
      where: { schoolId, status: "ativo" },
    });

    let limitWarning = false;
    if (status === "ativo" && currentActiveCount >= school.studentLimit) {
      if (school.limitPolicy === "block") {
        return NextResponse.json(
          {
            error: `Limite do plano atingido (${currentActiveCount}/${school.studentLimit} alunos ativos). Ajuste a faixa de alunos no Console Técnico (/admin) para liberar novas matrículas.`,
          },
          { status: 403 }
        );
      }
      limitWarning = true;
    }

    let classroomId: string | null =
      typeof body.classroomId === "string" && body.classroomId.trim()
        ? body.classroomId.trim()
        : null;

    let classroomEtapa: string | null = null;
    if (!classroomId) {
      return NextResponse.json(
        { error: "Selecione a turma do aluno para concluir a matrícula." },
        { status: 400 }
      );
    }
    const validClassroom = await prisma.classroom.findFirst({
      where: { id: classroomId, schoolId },
      select: { id: true, etapa: true, nome: true },
    });
    if (!validClassroom) {
      return NextResponse.json(
        { error: "Turma selecionada não encontrada nesta escola." },
        { status: 400 }
      );
    }
    classroomEtapa = validClassroom.etapa;

    const rawBirthDate =
      typeof body.dataNascimento === "string" ? body.dataNascimento.trim() : "";
    if (rawBirthDate) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const birthYear = Number(rawBirthDate.split("-")[0]);
      const approxAge = new Date().getFullYear() - birthYear;
      if (rawBirthDate > todayIso || !birthYear || birthYear < 1920) {
        return NextResponse.json(
          { error: "Data de nascimento inválida." },
          { status: 400 }
        );
      }
      if (classroomEtapa === "infantil" && approxAge > 7) {
        return NextResponse.json(
          {
            error: `Data de nascimento (${rawBirthDate}) incompatível com Educação Infantil (~${approxAge} anos).`,
          },
          { status: 400 }
        );
      }
    }

    const customMatricula =
      typeof body.matricula === "string" ? body.matricula.trim() : "";
    const matricula =
      customMatricula || (await generateMatricula(schoolId, school.anoLetivo));

    const duplicate = await prisma.student.findUnique({
      where: { schoolId_matricula: { schoolId, matricula } },
      select: { id: true },
    });
    if (duplicate) {
      return NextResponse.json(
        { error: `Já existe um aluno com a matrícula "${matricula}" nesta escola.` },
        { status: 409 }
      );
    }

    const sameFinancialGuardian = body.sameFinancialGuardian !== false;

    const created = await prisma.student.create({
      data: {
        schoolId,
        classroomId,
        matricula,
        nome,
        dataNascimento:
          typeof body.dataNascimento === "string" && body.dataNascimento.trim()
            ? body.dataNascimento.trim()
            : null,
        status,
        observacoes:
          typeof body.observacoes === "string" && body.observacoes.trim()
            ? body.observacoes.trim()
            : null,
        guardianName,
        guardianRelation:
          typeof body.guardianRelation === "string" && body.guardianRelation.trim()
            ? body.guardianRelation.trim()
            : "Mãe",
        guardianPhone,
        guardianEmail:
          typeof body.guardianEmail === "string" && body.guardianEmail.trim()
            ? body.guardianEmail.trim()
            : null,
        sameFinancialGuardian,
        financialGuardianName: sameFinancialGuardian
          ? null
          : typeof body.financialGuardianName === "string"
          ? body.financialGuardianName.trim() || null
          : null,
        financialGuardianCpf: sameFinancialGuardian
          ? null
          : typeof body.financialGuardianCpf === "string"
          ? body.financialGuardianCpf.trim() || null
          : null,
        financialGuardianPhone: sameFinancialGuardian
          ? null
          : typeof body.financialGuardianPhone === "string"
          ? body.financialGuardianPhone.trim() || null
          : null,
      },
      include: {
        classroom: {
          select: {
            id: true,
            nome: true,
            serie: true,
            etapa: true,
            turno: true,
            teachingModel: true,
          },
        },
      },
    });

    const activeStudentsCount = await syncSchoolActiveStudentsCount(schoolId);
    const ip = getClientIp(request);

    // Auto-provision portal login for the guardian with temporary password + first-access reset
    const generatedCredentials =
      body.createGuardianLogin === false
        ? null
        : await provisionUserAccount({
            schoolId,
            schoolSlug: school.slug,
            nome: created.guardianName,
            email: created.guardianEmail,
            fallbackPrefix: `resp.${created.matricula}`,
            role: "responsavel",
            cargo: `${created.guardianRelation} de ${created.nome}`,
            studentId: created.id,
            createdByUserId: access.user.id,
            ipAddress: ip,
          });

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "student.create",
      resource: "student",
      resourceId: created.id,
      details: {
        matricula: created.matricula,
        guardianLoginCreated: Boolean(generatedCredentials?.created),
      },
      ipAddress: ip,
    });

    return NextResponse.json(
      {
        student: serializeStudent(created),
        activeStudentsCount,
        limitWarning,
        generatedCredentials,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/schools/[id]/students error:", error);
    return NextResponse.json(
      { error: "Erro ao matricular aluno." },
      { status: 500 }
    );
  }
}
