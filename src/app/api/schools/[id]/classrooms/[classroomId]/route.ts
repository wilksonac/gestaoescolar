import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  normalizeStage,
  normalizeTeachingModel,
  serializeClassroom,
  SubjectAssignment,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import { getClientIp, recordAuditLog } from "@/lib/security";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; classroomId: string }> }
) {
  try {
    const { id: schoolId, classroomId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "academico",
      requiredPermission: "alunos",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.classroom.findFirst({
      where: { id: classroomId, schoolId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Turma não encontrada." }, { status: 404 });
    }

    const body = await request.json();
    const etapa =
      body.etapa !== undefined
        ? normalizeStage(body.etapa)
        : normalizeStage(existing.etapa);
    const teachingModel =
      body.teachingModel !== undefined
        ? normalizeTeachingModel(body.teachingModel, etapa)
        : normalizeTeachingModel(existing.teachingModel, etapa);

    const data: Record<string, unknown> = { etapa, teachingModel };

    if (typeof body.nome === "string" && body.nome.trim()) {
      data.nome = body.nome.trim();
    }
    if (typeof body.serie === "string" && body.serie.trim()) {
      data.serie = body.serie.trim();
    }
    if (typeof body.turno === "string" && body.turno.trim()) {
      data.turno = body.turno.trim();
    }
    if (typeof body.capacidade === "number" && body.capacidade >= 1) {
      data.capacidade = Math.min(200, Math.round(body.capacidade));
    }

    if (teachingModel === "polivalente") {
      if (body.regentTeacherName !== undefined) {
        data.regentTeacherName =
          typeof body.regentTeacherName === "string"
            ? body.regentTeacherName.trim() || null
            : null;
      }
      data.subjectAssignments = "[]";
    } else {
      data.regentTeacherName = null;
      if (Array.isArray(body.subjectAssignments)) {
        const cleanSubjects: SubjectAssignment[] = body.subjectAssignments
          .filter(
            (item: unknown): item is SubjectAssignment =>
              typeof item === "object" &&
              item !== null &&
              typeof (item as SubjectAssignment).disciplina === "string" &&
              (item as SubjectAssignment).disciplina.trim().length > 0
          )
          .map((item: SubjectAssignment) => ({
            disciplina: item.disciplina.trim(),
            professor:
              typeof item.professor === "string" ? item.professor.trim() : "",
          }));
        data.subjectAssignments = JSON.stringify(cleanSubjects);
      }
    }

    const updated = await prisma.classroom.update({
      where: { id: classroomId },
      data,
      include: {
        students: { select: { status: true } },
      },
    });

    return NextResponse.json({ classroom: serializeClassroom(updated) });
  } catch (error) {
    console.error("PATCH /api/schools/[id]/classrooms/[classroomId] error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar turma." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; classroomId: string }> }
) {
  try {
    const { id: schoolId, classroomId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "academico",
      requiredPermission: "alunos",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.classroom.findFirst({
      where: { id: classroomId, schoolId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Turma não encontrada." }, { status: 404 });
    }

    await prisma.classroom.delete({ where: { id: classroomId } });
    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "classroom.delete",
      resource: "classroom",
      resourceId: classroomId,
      details: { nome: existing.nome },
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/schools/[id]/classrooms/[classroomId] error:", error);
    return NextResponse.json(
      { error: "Erro ao excluir turma." },
      { status: 500 }
    );
  }
}
