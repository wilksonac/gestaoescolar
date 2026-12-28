import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  calculateGradeAverage,
  clampGrade,
  ensureSeedAcademicData,
  GradeRecordDto,
  normalizeBimestre,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import {
  checkRateLimit,
  clampOptionalString,
  MAX_BATCH_ENTRIES,
} from "@/lib/security";

export async function GET(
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

    await ensureSeedAcademicData(schoolId);

    const { searchParams } = new URL(request.url);
    const classroomId = searchParams.get("classroomId") ?? "";
    const bimestre = normalizeBimestre(searchParams.get("bimestre"));
    const disciplina = (searchParams.get("disciplina") ?? "Geral").trim() || "Geral";

    if (!classroomId) {
      const allGrades = await prisma.gradeRecord.findMany({
        where: { schoolId, bimestre },
        select: { media: true },
      });
      const validMedias = allGrades
        .map((g) => g.media)
        .filter((m): m is number => typeof m === "number");
      const avg =
        validMedias.length > 0
          ? Math.round(
              (validMedias.reduce((a, b) => a + b, 0) / validMedias.length) * 10
            ) / 10
          : null;

      return NextResponse.json({
        summary: {
          bimestre,
          totalRecords: allGrades.length,
          overallAverage: avg,
        },
      });
    }

    const rows = await prisma.gradeRecord.findMany({
      where: {
        schoolId,
        classroomId,
        bimestre,
        disciplina,
      },
    });

    const records: GradeRecordDto[] = rows.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      bimestre: normalizeBimestre(r.bimestre),
      disciplina: r.disciplina,
      nota1: r.nota1,
      nota2: r.nota2,
      recuperacao: r.recuperacao,
      media: r.media,
      observacao: r.observacao,
    }));

    return NextResponse.json({ records });
  } catch (error) {
    console.error("GET /api/schools/[id]/grades error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar notas." },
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

    const rl = checkRateLimit(`grades:${access.user.id}`, 40, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas requisições de lançamento de notas. Aguarde." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const body = await request.json();
    const classroomId =
      typeof body.classroomId === "string" ? body.classroomId.trim() : "";
    const bimestre = normalizeBimestre(body.bimestre);
    const disciplina =
      typeof body.disciplina === "string" && body.disciplina.trim()
        ? body.disciplina.trim().slice(0, 80)
        : "Geral";
    const entries = Array.isArray(body.entries)
      ? body.entries.slice(0, MAX_BATCH_ENTRIES)
      : [];

    if (!classroomId) {
      return NextResponse.json(
        { error: "Turma é obrigatória para lançar notas." },
        { status: 400 }
      );
    }

    const validClassroom = await prisma.classroom.findFirst({
      where: { id: classroomId, schoolId },
      select: { id: true },
    });
    if (!validClassroom) {
      return NextResponse.json(
        { error: "Turma não encontrada nesta escola." },
        { status: 404 }
      );
    }

    const validEntries = entries.filter(
      (e: unknown): e is {
        studentId: string;
        nota1?: unknown;
        nota2?: unknown;
        recuperacao?: unknown;
        observacao?: string | null;
      } =>
        typeof e === "object" &&
        e !== null &&
        typeof (e as { studentId?: unknown }).studentId === "string"
    );

    const requestedIds: string[] = Array.from(
      new Set<string>(validEntries.map((e: { studentId: string }) => e.studentId))
    );
    const ownedStudents = await prisma.student.findMany({
      where: { schoolId, id: { in: requestedIds } },
      select: { id: true, nome: true },
    });
    const ownedMap = new Map(ownedStudents.map((s) => [s.id, s.nome]));

    const parseStrictGrade = (
      raw: unknown,
      fieldLabel: string,
      studentName: string
    ): { ok: true; value: number | null } | { ok: false; error: string } => {
      if (raw === null || raw === undefined || raw === "") {
        return { ok: true, value: null };
      }
      const normalized =
        typeof raw === "string" ? raw.trim().replace(",", ".") : raw;
      if (normalized === "") return { ok: true, value: null };
      const num = Number(normalized);
      if (!Number.isFinite(num) || num < 0 || num > 10) {
        return {
          ok: false,
          error: `Nota inválida em "${fieldLabel}" para ${studentName}: informe um número entre 0 e 10.`,
        };
      }
      return { ok: true, value: Math.round(num * 10) / 10 };
    };

    const validatedRows: Array<{
      studentId: string;
      nota1: number | null;
      nota2: number | null;
      recuperacao: number | null;
      media: number | null;
      observacao: string | null;
    }> = [];

    for (const entry of validEntries) {
      const studentName = ownedMap.get(entry.studentId);
      if (!studentName) continue;
      const r1 = parseStrictGrade(entry.nota1, "Av. 1", studentName);
      if (!r1.ok) return NextResponse.json({ error: r1.error }, { status: 400 });
      const r2 = parseStrictGrade(entry.nota2, "Av. 2", studentName);
      if (!r2.ok) return NextResponse.json({ error: r2.error }, { status: 400 });
      const rRec = parseStrictGrade(entry.recuperacao, "Recuperação", studentName);
      if (!rRec.ok) return NextResponse.json({ error: rRec.error }, { status: 400 });

      validatedRows.push({
        studentId: entry.studentId,
        nota1: r1.value,
        nota2: r2.value,
        recuperacao: rRec.value,
        media: calculateGradeAverage(r1.value, r2.value, rRec.value),
        observacao: clampOptionalString(entry.observacao, 300),
      });
    }

    const operations = validatedRows.map((entry) => {
      return prisma.gradeRecord.upsert({
        where: {
          classroomId_studentId_bimestre_disciplina: {
            classroomId,
            studentId: entry.studentId,
            bimestre,
            disciplina,
          },
        },
        update: {
          nota1: entry.nota1,
          nota2: entry.nota2,
          recuperacao: entry.recuperacao,
          media: entry.media,
          observacao: entry.observacao,
        },
        create: {
          schoolId,
          classroomId,
          studentId: entry.studentId,
          bimestre,
          disciplina,
          nota1: entry.nota1,
          nota2: entry.nota2,
          recuperacao: entry.recuperacao,
          media: entry.media,
          observacao: entry.observacao,
        },
      });
    });

    const saved = await prisma.$transaction(operations);

    const records: GradeRecordDto[] = saved.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      bimestre: normalizeBimestre(r.bimestre),
      disciplina: r.disciplina,
      nota1: r.nota1,
      nota2: r.nota2,
      recuperacao: r.recuperacao,
      media: r.media,
      observacao: r.observacao,
    }));

    return NextResponse.json({
      records,
      savedCount: records.length,
    });
  } catch (error) {
    console.error("POST /api/schools/[id]/grades error:", error);
    return NextResponse.json(
      { error: "Erro ao salvar notas." },
      { status: 500 }
    );
  }
}
