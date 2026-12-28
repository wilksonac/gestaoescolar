import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ensureSeedAcademicData,
  normalizeStage,
  normalizeTeachingModel,
  serializeClassroom,
  SubjectAssignment,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import { clampString } from "@/lib/security";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao", "professor"],
      requiredPermission: ["alunos", "comunicados", "professores", "relatorios"],
    });
    if ("error" in access) return access.error;

    await ensureSeedAcademicData(schoolId);

    const classrooms = await prisma.classroom.findMany({
      where: { schoolId },
      include: {
        students: {
          select: { status: true },
        },
      },
      orderBy: [{ createdAt: "asc" }],
    });

    return NextResponse.json({
      classrooms: classrooms.map(serializeClassroom),
    });
  } catch (error) {
    console.error("GET /api/schools/[id]/classrooms error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar turmas da escola." },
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
    const nome = clampString(body.nome, 100);
    const serie = clampString(body.serie, 80);
    const etapa = normalizeStage(body.etapa);
    const turno =
      typeof body.turno === "string" && body.turno.trim()
        ? body.turno.trim()
        : "Manhã";
    const capacidade =
      typeof body.capacidade === "number" && body.capacidade >= 1
        ? Math.min(200, Math.round(body.capacidade))
        : 25;
    const teachingModel = normalizeTeachingModel(body.teachingModel, etapa);

    if (!nome || !serie) {
      return NextResponse.json(
        { error: "Nome da turma e série são obrigatórios." },
        { status: 400 }
      );
    }

    const regentTeacherName =
      teachingModel === "polivalente" && typeof body.regentTeacherName === "string"
        ? body.regentTeacherName.trim() || null
        : null;

    const rawSubjects: SubjectAssignment[] =
      teachingModel === "disciplinas" && Array.isArray(body.subjectAssignments)
        ? body.subjectAssignments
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
            }))
        : [];

    const created = await prisma.classroom.create({
      data: {
        schoolId,
        nome,
        etapa,
        serie,
        turno,
        anoLetivo: school.anoLetivo,
        capacidade,
        teachingModel,
        regentTeacherName,
        subjectAssignments: JSON.stringify(rawSubjects),
      },
      include: {
        students: { select: { status: true } },
      },
    });

    return NextResponse.json(
      { classroom: serializeClassroom(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/schools/[id]/classrooms error:", error);
    return NextResponse.json(
      { error: "Erro ao criar turma." },
      { status: 500 }
    );
  }
}
