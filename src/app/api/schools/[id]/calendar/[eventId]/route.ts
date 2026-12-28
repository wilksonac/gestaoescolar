import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { getClientIp, recordAuditLog } from "@/lib/security";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; eventId: string }> }
) {
  try {
    const { id: schoolId, eventId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "calendario",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.calendarEvent.findFirst({
      where: { id: eventId, schoolId },
      select: { id: true, titulo: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Evento não encontrado." },
        { status: 404 }
      );
    }

    await prisma.calendarEvent.delete({ where: { id: eventId } });
    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "calendar.delete",
      resource: "calendarEvent",
      resourceId: eventId,
      details: { titulo: existing.titulo },
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/schools/[id]/calendar/[eventId] error:", error);
    return NextResponse.json(
      { error: "Erro ao excluir evento." },
      { status: 500 }
    );
  }
}
