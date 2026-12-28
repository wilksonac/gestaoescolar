import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { getClientIp, recordAuditLog } from "@/lib/security";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; announcementId: string }> }
) {
  try {
    const { id: schoolId, announcementId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "comunicados",
      requiredPermission: "comunicados",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.announcement.findFirst({
      where: { id: announcementId, schoolId },
      select: { id: true, titulo: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Comunicado não encontrado." },
        { status: 404 }
      );
    }

    await prisma.announcement.delete({ where: { id: announcementId } });
    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "announcement.delete",
      resource: "announcement",
      resourceId: announcementId,
      details: { titulo: existing.titulo },
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error(
      "DELETE /api/schools/[id]/announcements/[announcementId] error:",
      error
    );
    return NextResponse.json(
      { error: "Erro ao excluir comunicado." },
      { status: 500 }
    );
  }
}
