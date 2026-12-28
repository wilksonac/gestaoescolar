import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ensureSeedAcademicData,
  OccurrenceCategory,
  StudentOccurrenceRecord,
} from "@/lib/academic";
import {
  requireSchoolAccess,
  resolveRequestedGuardianStudentId,
  resolveTeacherClassroomIds,
} from "@/lib/auth";
import { clampString } from "@/lib/security";

function normalizeOccurrenceType(value: unknown): OccurrenceCategory {
  if (
    value === "elogio" ||
    value === "recado" ||
    value === "atencao" ||
    value === "ocorrencia"
  ) {
    return value;
  }
  return "recado";
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId);
    if ("error" in access) return access.error;

    await ensureSeedAcademicData(schoolId);

    const { searchParams } = new URL(request.url);
    // Responsavel can ONLY see occurrences for their own children AND marked visibleToFamily=true
    const isResponsavel = access.user.role === "responsavel";
    const studentId = isResponsavel
      ? await resolveRequestedGuardianStudentId(
          schoolId,
          access.user,
          searchParams.get("studentId")
        )
      : searchParams.get("studentId")?.trim() || null;
    const onlyVisibleToFamily =
      isResponsavel || searchParams.get("familyOnly") === "true";

    const isProfessor = access.user.role === "professor";
    const allowedTeacherClassrooms = isProfessor
      ? await resolveTeacherClassroomIds(schoolId, access.user)
      : null;

    const rows = await prisma.studentOccurrence.findMany({
      where: {
        schoolId,
        ...(studentId ? { studentId } : {}),
        ...(onlyVisibleToFamily ? { visibleToFamily: true } : {}),
        ...(isProfessor
          ? {
              classroomId: {
                in:
                  allowedTeacherClassrooms && allowedTeacherClassrooms.length > 0
                    ? allowedTeacherClassrooms
                    : ["__none__"],
              },
            }
          : {}),
      },
      include: {
        student: {
          select: {
            nome: true,
            classroom: { select: { nome: true } },
          },
        },
      },
      orderBy: [{ data: "desc" }, { createdAt: "desc" }],
    });

    const occurrences: StudentOccurrenceRecord[] = rows.map((r) => ({
      id: r.id,
      schoolId: r.schoolId,
      studentId: r.studentId,
      studentName: r.student.nome,
      classroomName: r.student.classroom?.nome ?? null,
      teacherName: r.teacherName,
      tipo: normalizeOccurrenceType(r.tipo),
      titulo: r.titulo,
      descricao: r.descricao,
      data: r.data,
      visibleToFamily: r.visibleToFamily,
      createdAt: r.createdAt.toISOString(),
    }));

    return NextResponse.json({ occurrences });
  } catch (error) {
    console.error("GET /api/schools/[id]/occurrences error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar ocorrências e recados." },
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
      roles: ["admin", "direcao", "professor"],
      requiredFeature: "professores",
    });
    if ("error" in access) return access.error;

    const body = await request.json();
    const studentId = clampString(body.studentId, 80);
    const titulo = clampString(body.titulo, 160);
    const descricao = clampString(body.descricao, 2000);

    if (!studentId || !titulo || !descricao) {
      return NextResponse.json(
        { error: "Aluno, título e descrição são obrigatórios." },
        { status: 400 }
      );
    }

    const student = await prisma.student.findFirst({
      where: { id: studentId, schoolId },
      select: { id: true, classroomId: true },
    });
    if (!student) {
      return NextResponse.json(
        { error: "Aluno não encontrado nesta escola." },
        { status: 404 }
      );
    }

    if (access.user.role === "professor") {
      const allowedRooms = await resolveTeacherClassroomIds(schoolId, access.user);
      if (!student.classroomId || !allowedRooms.includes(student.classroomId)) {
        return NextResponse.json(
          {
            error:
              "Acesso negado: você só pode registrar ocorrências para alunos das suas turmas.",
          },
          { status: 403 }
        );
      }
    }

    const created = await prisma.studentOccurrence.create({
      data: {
        schoolId,
        studentId: student.id,
        classroomId: student.classroomId,
        teacherName:
          access.user.role === "professor"
            ? access.user.nome
            : clampString(body.teacherName, 140) || access.user.nome,
        tipo: normalizeOccurrenceType(body.tipo),
        titulo,
        descricao,
        data:
          typeof body.data === "string" && body.data.trim()
            ? body.data.trim()
            : getTodayIso(),
        visibleToFamily: body.visibleToFamily !== false,
      },
    });

    return NextResponse.json({ occurrence: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/schools/[id]/occurrences error:", error);
    return NextResponse.json(
      { error: "Erro ao registrar ocorrência." },
      { status: 500 }
    );
  }
}
