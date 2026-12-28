import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  seedDemoAcademicData,
  serializeClassroom,
  serializeStudent,
  serializeTeacher,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import { checkRateLimit, getClientIp, recordAuditLog } from "@/lib/security";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Reset de cenário fictício desabilitado em produção." },
        { status: 403 }
      );
    }

    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requireSchoolAdmin: true,
    });
    if ("error" in access) return access.error;

    const rl = checkRateLimit(`seed-demo:${schoolId}`, 5, 5 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Aguarde antes de resetar o cenário novamente." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    await seedDemoAcademicData(schoolId, { reset: true });

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "school.seed_demo",
      resource: "school",
      resourceId: schoolId,
      ipAddress: getClientIp(request),
    });

    const [classrooms, students, teachers, updatedSchool] = await Promise.all([
      prisma.classroom.findMany({
        where: { schoolId },
        include: { students: { select: { status: true } } },
        orderBy: [{ createdAt: "asc" }],
      }),
      prisma.student.findMany({
        where: { schoolId },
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
      }),
      prisma.teacher.findMany({
        where: { schoolId },
        orderBy: [{ status: "asc" }, { nome: "asc" }],
      }),
      prisma.school.findUnique({ where: { id: schoolId } }),
    ]);

    return NextResponse.json({
      classrooms: classrooms.map(serializeClassroom),
      students: students.map(serializeStudent),
      teachers: teachers.map((t) => serializeTeacher(t, classrooms)),
      activeStudentsCount: updatedSchool?.activeStudentsCount ?? 0,
    });
  } catch (error) {
    console.error("POST /api/schools/[id]/seed-demo error:", error);
    return NextResponse.json(
      { error: "Erro ao montar cenário fictício de teste." },
      { status: 500 }
    );
  }
}
