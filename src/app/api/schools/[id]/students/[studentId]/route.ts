import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  normalizeStudentStatus,
  serializeStudent,
  syncSchoolActiveStudentsCount,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import { getClientIp, recordAuditLog } from "@/lib/security";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; studentId: string }> }
) {
  try {
    const { id: schoolId, studentId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "academico",
      requiredPermission: "alunos",
    });
    if ("error" in access) return access.error;

    const school = access.school;
    const existing = await prisma.student.findFirst({
      where: { id: studentId, schoolId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Aluno não encontrado." }, { status: 404 });
    }

    const body = await request.json();
    const nextStatus =
      body.status !== undefined
        ? normalizeStudentStatus(body.status)
        : normalizeStudentStatus(existing.status);

    let limitWarning = false;
    if (existing.status !== "ativo" && nextStatus === "ativo") {
      const currentActiveCount = await prisma.student.count({
        where: { schoolId, status: "ativo" },
      });
      if (currentActiveCount >= school.studentLimit) {
        if (school.limitPolicy === "block") {
          return NextResponse.json(
            {
              error: `Limite do plano atingido (${currentActiveCount}/${school.studentLimit} alunos ativos). Não é possível reativar sem ampliar a faixa em /admin.`,
            },
            { status: 403 }
          );
        }
        limitWarning = true;
      }
    }

    const data: Record<string, unknown> = { status: nextStatus };

    if (typeof body.nome === "string" && body.nome.trim()) {
      data.nome = body.nome.trim();
    }
    if (typeof body.matricula === "string" && body.matricula.trim()) {
      const mat = body.matricula.trim();
      if (mat !== existing.matricula) {
        const dup = await prisma.student.findUnique({
          where: { schoolId_matricula: { schoolId, matricula: mat } },
          select: { id: true },
        });
        if (dup) {
          return NextResponse.json(
            { error: `Já existe um aluno com a matrícula "${mat}".` },
            { status: 409 }
          );
        }
        data.matricula = mat;
      }
    }
    if (body.classroomId !== undefined) {
      if (!body.classroomId) {
        data.classroomId = null;
      } else if (typeof body.classroomId === "string") {
        const valid = await prisma.classroom.findFirst({
          where: { id: body.classroomId, schoolId },
          select: { id: true },
        });
        data.classroomId = valid ? valid.id : null;
      }
    }
    if (body.dataNascimento !== undefined) {
      data.dataNascimento =
        typeof body.dataNascimento === "string" && body.dataNascimento.trim()
          ? body.dataNascimento.trim()
          : null;
    }
    if (body.observacoes !== undefined) {
      data.observacoes =
        typeof body.observacoes === "string" && body.observacoes.trim()
          ? body.observacoes.trim()
          : null;
    }
    if (typeof body.guardianName === "string" && body.guardianName.trim()) {
      data.guardianName = body.guardianName.trim();
    }
    if (typeof body.guardianRelation === "string" && body.guardianRelation.trim()) {
      data.guardianRelation = body.guardianRelation.trim();
    }
    if (typeof body.guardianPhone === "string" && body.guardianPhone.trim()) {
      data.guardianPhone = body.guardianPhone.trim();
    }
    if (body.guardianEmail !== undefined) {
      data.guardianEmail =
        typeof body.guardianEmail === "string" && body.guardianEmail.trim()
          ? body.guardianEmail.trim()
          : null;
    }

    if (body.sameFinancialGuardian !== undefined) {
      const same = Boolean(body.sameFinancialGuardian);
      data.sameFinancialGuardian = same;
      if (same) {
        data.financialGuardianName = null;
        data.financialGuardianCpf = null;
        data.financialGuardianPhone = null;
      } else {
        data.financialGuardianName =
          typeof body.financialGuardianName === "string"
            ? body.financialGuardianName.trim() || null
            : existing.financialGuardianName;
        data.financialGuardianCpf =
          typeof body.financialGuardianCpf === "string"
            ? body.financialGuardianCpf.trim() || null
            : existing.financialGuardianCpf;
        data.financialGuardianPhone =
          typeof body.financialGuardianPhone === "string"
            ? body.financialGuardianPhone.trim() || null
            : existing.financialGuardianPhone;
      }
    }

    const updated = await prisma.student.update({
      where: { id: studentId },
      data,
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

    return NextResponse.json({
      student: serializeStudent(updated),
      activeStudentsCount,
      limitWarning,
    });
  } catch (error) {
    console.error("PATCH /api/schools/[id]/students/[studentId] error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar aluno." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; studentId: string }> }
) {
  try {
    const { id: schoolId, studentId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "academico",
      requiredPermission: "alunos",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.student.findFirst({
      where: { id: studentId, schoolId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Aluno não encontrado." }, { status: 404 });
    }

    await prisma.student.delete({ where: { id: studentId } });
    const activeStudentsCount = await syncSchoolActiveStudentsCount(schoolId);

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "student.delete",
      resource: "student",
      resourceId: studentId,
      details: { matricula: existing.matricula },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ ok: true, activeStudentsCount });
  } catch (error) {
    console.error("DELETE /api/schools/[id]/students/[studentId] error:", error);
    return NextResponse.json(
      { error: "Erro ao remover aluno." },
      { status: 500 }
    );
  }
}
