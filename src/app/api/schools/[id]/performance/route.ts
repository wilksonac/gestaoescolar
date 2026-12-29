import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  BIMESTRES,
  ensureSeedAcademicData,
  normalizeBimestre,
  normalizeStage,
  normalizeStudentStatus,
  parsePedagogicalCriteria,
} from "@/lib/academic";
import {
  requireSchoolAccess,
  resolveRequestedGuardianStudentId,
  resolveTeacherClassroomIds,
} from "@/lib/auth";

export interface StudentGradeEntry {
  bimestre: string;
  disciplina: string;
  nota1: number | null;
  nota2: number | null;
  recuperacao: number | null;
  media: number | null;
  observacao: string | null;
}

export interface StudentPerformanceSummary {
  studentId: string;
  nome: string;
  matricula: string;
  status: string;
  guardianName: string;
  guardianPhone: string;
  classroomId: string | null;
  classroomName: string | null;
  etapa: string | null;
  serie: string | null;
  turno: string | null;
  bimestreAverage: number | null;
  lowGradesCount: number;
  evaluatedSubjectsCount: number;
  frequencyPct: number;
  totalClasses: number;
  absentCount: number;
  justifiedCount: number;
  pedagogicalStatus: "atencao" | "destaque" | "regular" | "pendente";
  curriculumSubjects?: string[];
  grades: StudentGradeEntry[];
}

export interface ClassroomPerformanceSummary {
  classroomId: string;
  nome: string;
  etapa: string;
  serie: string;
  turno: string;
  studentsCount: number;
  averageGrade: number | null;
  frequencyPct: number | null;
  attentionCount: number;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      requiredPermission: ["relatorios", "alunos"],
    });
    if ("error" in access) return access.error;
    const { school } = access;

    await ensureSeedAcademicData(schoolId);

    const { searchParams } = new URL(request.url);
    const bimestre = normalizeBimestre(
      searchParams.get("bimestre") ?? school.bimestreAtual
    );
    // Enforce family-scoped studentId for responsavel (supports multiple children, prevents IDOR)
    const studentIdFilter =
      access.user.role === "responsavel"
        ? await resolveRequestedGuardianStudentId(
            schoolId,
            access.user,
            searchParams.get("studentId")
          )
        : searchParams.get("studentId")?.trim() || null;

    const isProfessor = access.user.role === "professor";
    const allowedTeacherClassrooms = isProfessor
      ? await resolveTeacherClassroomIds(schoolId, access.user)
      : null;

    const [classrooms, students, grades, attendance] = await Promise.all([
      prisma.classroom.findMany({
        where: {
          schoolId,
          ...(isProfessor
            ? {
                id: {
                  in:
                    allowedTeacherClassrooms && allowedTeacherClassrooms.length > 0
                      ? allowedTeacherClassrooms
                      : ["__none__"],
                },
              }
            : {}),
        },
        orderBy: [{ createdAt: "asc" }],
      }),
      prisma.student.findMany({
        where: {
          schoolId,
          ...(studentIdFilter ? { id: studentIdFilter } : { status: "ativo" }),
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
          classroom: {
            select: {
              id: true,
              nome: true,
              etapa: true,
              serie: true,
              turno: true,
              teachingModel: true,
              subjectAssignments: true,
            },
          },
        },
        orderBy: [{ nome: "asc" }],
      }),
      prisma.gradeRecord.findMany({
        where: {
          schoolId,
          ...(studentIdFilter ? { studentId: studentIdFilter } : {}),
        },
      }),
      prisma.attendanceRecord.findMany({
        where: {
          schoolId,
          ...(studentIdFilter ? { studentId: studentIdFilter } : {}),
        },
        select: {
          studentId: true,
          status: true,
        },
      }),
    ]);

    const schoolCriteriaRow = await prisma.school.findUnique({
      where: { id: schoolId },
      select: { pedagogicalCriteria: true },
    });
    const criteria = parsePedagogicalCriteria(
      schoolCriteriaRow?.pedagogicalCriteria
    );

    // Group grades by studentId
    const gradesByStudent = new Map<string, StudentGradeEntry[]>();
    for (const g of grades) {
      const list = gradesByStudent.get(g.studentId) ?? [];
      list.push({
        bimestre: g.bimestre,
        disciplina: g.disciplina,
        nota1: g.nota1,
        nota2: g.nota2,
        recuperacao: g.recuperacao,
        media: g.media,
        observacao: g.observacao,
      });
      gradesByStudent.set(g.studentId, list);
    }

    // Group attendance stats by studentId
    const attByStudent = new Map<
      string,
      { total: number; present: number; absent: number; justified: number }
    >();
    for (const a of attendance) {
      const entry = attByStudent.get(a.studentId) ?? {
        total: 0,
        present: 0,
        absent: 0,
        justified: 0,
      };
      entry.total += 1;
      if (a.status === "presente") entry.present += 1;
      else if (a.status === "falta") entry.absent += 1;
      else if (a.status === "justificada") entry.justified += 1;
      attByStudent.set(a.studentId, entry);
    }

    const studentSummaries: StudentPerformanceSummary[] = students.map((s) => {
      const allStudentGrades = gradesByStudent.get(s.id) ?? [];
      const bimGrades = allStudentGrades.filter((g) => g.bimestre === bimestre);
      const validMedias = bimGrades
        .map((g) => g.media)
        .filter((m): m is number => typeof m === "number");

      const bimestreAverage =
        validMedias.length > 0
          ? Math.round(
              (validMedias.reduce((acc, v) => acc + v, 0) / validMedias.length) *
                10
            ) / 10
          : null;

      const lowGradesCount = validMedias.filter(
        (m) => m < criteria.atencaoNotaMin
      ).length;

      const att = attByStudent.get(s.id);
      const totalClasses = att?.total ?? 0;
      const absentCount = att?.absent ?? 0;
      const justifiedCount = att?.justified ?? 0;
      const frequencyPct =
        totalClasses > 0
          ? Math.round(
              (((att?.present ?? 0) + justifiedCount) / totalClasses) * 1000
            ) / 10
          : 100;

      let curriculumSubjects: string[] = [];
      if (s.classroom) {
        if (s.classroom.teachingModel === "disciplinas") {
          try {
            const parsed = JSON.parse(s.classroom.subjectAssignments || "[]");
            if (Array.isArray(parsed)) {
              curriculumSubjects = parsed
                .map((item: { disciplina?: unknown }) =>
                  typeof item?.disciplina === "string" ? item.disciplina.trim() : ""
                )
                .filter(Boolean);
            }
          } catch {
            // ignore
          }
        }
        if (curriculumSubjects.length === 0) {
          curriculumSubjects = ["Geral"];
        }
      }

      const allSubjectsEvaluated =
        curriculumSubjects.length === 0 ||
        validMedias.length >= curriculumSubjects.length;

      let pedagogicalStatus: "atencao" | "destaque" | "regular" | "pendente" =
        "pendente";
      if (bimestreAverage === null) {
        pedagogicalStatus =
          totalClasses > 0 && frequencyPct < criteria.atencaoFrequenciaMin
            ? "atencao"
            : "pendente";
      } else if (
        bimestreAverage < criteria.atencaoNotaMin ||
        lowGradesCount > 0 ||
        (totalClasses > 0 && frequencyPct < criteria.atencaoFrequenciaMin)
      ) {
        pedagogicalStatus = "atencao";
      } else if (
        bimestreAverage >= criteria.destaqueNotaMin &&
        (!criteria.exigirTodasDisciplinasDestaque || allSubjectsEvaluated) &&
        (totalClasses === 0 || frequencyPct >= criteria.destaqueFrequenciaMin)
      ) {
        pedagogicalStatus = "destaque";
      } else {
        pedagogicalStatus = "regular";
      }

      return {
        studentId: s.id,
        nome: s.nome,
        matricula: s.matricula,
        status: normalizeStudentStatus(s.status),
        guardianName: isProfessor ? "" : s.guardianName,
        guardianPhone: isProfessor ? "" : s.guardianPhone,
        classroomId: s.classroom?.id ?? null,
        classroomName: s.classroom?.nome ?? null,
        etapa: s.classroom ? normalizeStage(s.classroom.etapa) : null,
        serie: s.classroom?.serie ?? null,
        turno: s.classroom?.turno ?? null,
        bimestreAverage,
        lowGradesCount,
        evaluatedSubjectsCount: validMedias.length,
        frequencyPct,
        totalClasses,
        absentCount,
        justifiedCount,
        pedagogicalStatus,
        curriculumSubjects,
        grades: allStudentGrades,
      };
    });

    // Compute classroom summaries
    const classroomSummaries: ClassroomPerformanceSummary[] = classrooms.map(
      (c) => {
        const classStudents = studentSummaries.filter(
          (st) => st.classroomId === c.id
        );
        const avgs = classStudents
          .map((st) => st.bimestreAverage)
          .filter((v): v is number => v !== null);
        const averageGrade =
          avgs.length > 0
            ? Math.round(
                (avgs.reduce((acc, v) => acc + v, 0) / avgs.length) * 10
              ) / 10
            : null;
        const classWithAtt = classStudents.filter((st) => st.totalClasses > 0);
        const frequencyPct: number | null =
          classWithAtt.length > 0
            ? Math.round(
                (classWithAtt.reduce((acc, st) => acc + st.frequencyPct, 0) /
                  classWithAtt.length) *
                  10
              ) / 10
            : null;
        const attentionCount = classStudents.filter(
          (st) => st.pedagogicalStatus === "atencao"
        ).length;

        return {
          classroomId: c.id,
          nome: c.nome,
          etapa: normalizeStage(c.etapa),
          serie: c.serie,
          turno: c.turno,
          studentsCount: classStudents.length,
          averageGrade,
          frequencyPct,
          attentionCount,
        };
      }
    );

    const allAvgs = studentSummaries
      .map((st) => st.bimestreAverage)
      .filter((v): v is number => v !== null);
    const schoolAverage =
      allAvgs.length > 0
        ? Math.round(
            (allAvgs.reduce((acc, v) => acc + v, 0) / allAvgs.length) * 10
          ) / 10
        : null;

    // Overall frequency from raw attendance records (matches Dashboard exactly!)
    const totalAttRecords = attendance.length;
    const okAttRecords = attendance.filter(
      (a) => a.status === "presente" || a.status === "justificada"
    ).length;
    const overallFrequencyPct: number | null =
      totalAttRecords > 0
        ? Math.round((okAttRecords / totalAttRecords) * 1000) / 10
        : null;

    return NextResponse.json({
      bimestre,
      bimestres: BIMESTRES,
      criteria,
      kpis: {
        totalStudents: studentSummaries.length,
        evaluatedStudentsCount: allAvgs.length,
        schoolAverage,
        overallFrequencyPct,
        attentionCount: studentSummaries.filter(
          (s) => s.pedagogicalStatus === "atencao"
        ).length,
        destaqueCount: studentSummaries.filter(
          (s) => s.pedagogicalStatus === "destaque"
        ).length,
      },
      classrooms: classroomSummaries,
      students: studentSummaries,
    });
  } catch (error) {
    console.error("GET /api/schools/[id]/performance error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar desempenho pedagógico." },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "relatorios",
      requiredPermission: "relatorios",
    });
    if ("error" in access) return access.error;

    const body = await request.json();
    const criteria = parsePedagogicalCriteria(
      JSON.stringify(body.criteria ?? body)
    );

    await prisma.school.update({
      where: { id: schoolId },
      data: { pedagogicalCriteria: JSON.stringify(criteria) },
    });

    return NextResponse.json({ criteria });
  } catch (error) {
    console.error("PUT /api/schools/[id]/performance error:", error);
    return NextResponse.json(
      { error: "Erro ao salvar critérios pedagógicos." },
      { status: 500 }
    );
  }
}
