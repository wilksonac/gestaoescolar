import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { getClientIp, recordAuditLog } from "@/lib/security";

/**
 * Full school data backup export (JSON) for Direção Geral / Admin (LGPD portability & transparency).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requireSchoolAdmin: true,
    });
    if ("error" in access) return access.error;

    const [
      school,
      classrooms,
      teachers,
      students,
      invoices,
      announcements,
      calendarEvents,
      occurrences,
      grades,
      attendance,
    ] = await Promise.all([
      prisma.school.findUnique({ where: { id: schoolId } }),
      prisma.classroom.findMany({ where: { schoolId }, orderBy: { nome: "asc" } }),
      prisma.teacher.findMany({ where: { schoolId }, orderBy: { nome: "asc" } }),
      prisma.student.findMany({ where: { schoolId }, orderBy: { nome: "asc" } }),
      prisma.invoice.findMany({ where: { schoolId }, orderBy: { vencimento: "desc" } }),
      prisma.announcement.findMany({ where: { schoolId }, orderBy: { createdAt: "desc" } }),
      prisma.calendarEvent.findMany({ where: { schoolId }, orderBy: { data: "asc" } }),
      prisma.studentOccurrence.findMany({ where: { schoolId }, orderBy: { data: "desc" } }),
      prisma.gradeRecord.findMany({ where: { schoolId } }),
      prisma.attendanceRecord.findMany({ where: { schoolId } }),
    ]);

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "school.lgpd_export",
      resource: "school",
      resourceId: schoolId,
      details: {
        studentsCount: students.length,
        classroomsCount: classrooms.length,
        invoicesCount: invoices.length,
      },
      ipAddress: getClientIp(request),
    });

    const payload = {
      exportedAt: new Date().toISOString(),
      exportedBy: access.user.email,
      lgpdNotice:
        "Backup oficial dos dados escolares. Trate informações de menores conforme a LGPD (Lei 13.709/2018).",
      school,
      counts: {
        classrooms: classrooms.length,
        teachers: teachers.length,
        students: students.length,
        invoices: invoices.length,
        announcements: announcements.length,
        calendarEvents: calendarEvents.length,
        occurrences: occurrences.length,
        grades: grades.length,
        attendance: attendance.length,
      },
      classrooms,
      teachers,
      students,
      invoices,
      announcements,
      calendarEvents,
      occurrences,
      grades,
      attendance,
    };

    const filename = `backup-${school?.slug ?? "escola"}-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/schools/[id]/export error:", error);
    return NextResponse.json(
      { error: "Erro ao gerar backup da escola." },
      { status: 500 }
    );
  }
}
