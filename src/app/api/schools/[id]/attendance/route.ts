import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  AttendanceRecordDto,
  ensureSeedAcademicData,
  normalizeAttendanceStatus,
  StudentAttendanceStats,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import {
  checkRateLimit,
  clampOptionalString,
  MAX_BATCH_ENTRIES,
} from "@/lib/security";

async function buildStudentStats(
  schoolId: string,
  classroomId: string,
  disciplina: string
): Promise<StudentAttendanceStats[]> {
  const allRecords = await prisma.attendanceRecord.findMany({
    where: { schoolId, classroomId, disciplina },
    select: { studentId: true, status: true },
  });

  const statsMap = new Map<
    string,
    { total: number; present: number; absent: number; justified: number }
  >();

  for (const r of allRecords) {
    const entry = statsMap.get(r.studentId) ?? {
      total: 0,
      present: 0,
      absent: 0,
      justified: 0,
    };
    entry.total += 1;
    if (r.status === "presente") entry.present += 1;
    else if (r.status === "falta") entry.absent += 1;
    else if (r.status === "justificada") entry.justified += 1;
    statsMap.set(r.studentId, entry);
  }

  return Array.from(statsMap.entries()).map(([studentId, s]) => ({
    studentId,
    totalClasses: s.total,
    presentCount: s.present,
    absentCount: s.absent,
    justifiedCount: s.justified,
    frequencyPct:
      s.total > 0
        ? Math.round(((s.present + s.justified) / s.total) * 1000) / 10
        : 100,
  }));
}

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
    const date = searchParams.get("date") ?? "";
    const disciplina = (searchParams.get("disciplina") ?? "Geral").trim() || "Geral";

    if (!classroomId) {
      // Return overall attendance summary across school for dashboard KPIs
      const records = await prisma.attendanceRecord.findMany({
        where: { schoolId },
        select: { classroomId: true, status: true, date: true },
      });
      const total = records.length;
      const presentOrJustified = records.filter(
        (r) => r.status === "presente" || r.status === "justificada"
      ).length;
      const overallPct: number | null =
        total > 0 ? Math.round((presentOrJustified / total) * 1000) / 10 : null;

      return NextResponse.json({
        summary: {
          totalRecords: total,
          overallFrequencyPct: overallPct,
        },
      });
    }

    const [dayRecords, studentStats] = await Promise.all([
      prisma.attendanceRecord.findMany({
        where: {
          schoolId,
          classroomId,
          disciplina,
          ...(date ? { date } : {}),
        },
        orderBy: [{ date: "desc" }],
      }),
      buildStudentStats(schoolId, classroomId, disciplina),
    ]);

    const records: AttendanceRecordDto[] = dayRecords.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      date: r.date,
      disciplina: r.disciplina,
      status: normalizeAttendanceStatus(r.status),
      observacao: r.observacao,
    }));

    return NextResponse.json({
      records,
      studentStats,
    });
  } catch (error) {
    console.error("GET /api/schools/[id]/attendance error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar chamada." },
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

    const rl = checkRateLimit(`attendance:${access.user.id}`, 40, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas requisições de chamada. Aguarde alguns segundos." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const body = await request.json();
    const classroomId =
      typeof body.classroomId === "string" ? body.classroomId.trim() : "";
    const date = typeof body.date === "string" ? body.date.trim() : "";
    const disciplina =
      typeof body.disciplina === "string" && body.disciplina.trim()
        ? body.disciplina.trim().slice(0, 80)
        : "Geral";
    const entries = Array.isArray(body.entries)
      ? body.entries.slice(0, MAX_BATCH_ENTRIES)
      : [];

    if (!classroomId || !date) {
      return NextResponse.json(
        { error: "Turma e data são obrigatórios para registrar a chamada." },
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
      (e: unknown): e is { studentId: string; status: string; observacao?: string | null } =>
        typeof e === "object" &&
        e !== null &&
        typeof (e as { studentId?: unknown }).studentId === "string"
    );

    const requestedIds: string[] = Array.from(
      new Set<string>(validEntries.map((e: { studentId: string }) => e.studentId))
    );
    const ownedStudents = await prisma.student.findMany({
      where: { schoolId, id: { in: requestedIds } },
      select: { id: true },
    });
    const ownedSet = new Set(ownedStudents.map((s) => s.id));

    const operations = validEntries
      .filter((entry: { studentId: string }) => ownedSet.has(entry.studentId))
      .map((entry: { studentId: string; status: string; observacao?: string | null }) => {
        const status = normalizeAttendanceStatus(entry.status);
        const observacao = clampOptionalString(entry.observacao, 300);
        return prisma.attendanceRecord.upsert({
          where: {
            classroomId_studentId_date_disciplina: {
              classroomId,
              studentId: entry.studentId,
              date,
              disciplina,
            },
          },
          update: { status, observacao },
          create: {
            schoolId,
            classroomId,
            studentId: entry.studentId,
            date,
            disciplina,
            status,
            observacao,
          },
        });
      });

    const saved = await prisma.$transaction(operations);
    const studentStats = await buildStudentStats(schoolId, classroomId, disciplina);

    const records: AttendanceRecordDto[] = saved.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      date: r.date,
      disciplina: r.disciplina,
      status: normalizeAttendanceStatus(r.status),
      observacao: r.observacao,
    }));

    return NextResponse.json({
      records,
      studentStats,
      savedCount: records.length,
    });
  } catch (error) {
    console.error("POST /api/schools/[id]/attendance error:", error);
    return NextResponse.json(
      { error: "Erro ao salvar chamada." },
      { status: 500 }
    );
  }
}
