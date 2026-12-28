import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { getClientIp, recordAuditLog } from "@/lib/security";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; occurrenceId: string }> }
) {
  try {
    const { id: schoolId, occurrenceId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao", "professor"],
      requiredFeature: "professores",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.studentOccurrence.findFirst({
      where: { id: occurrenceId, schoolId },
      select: { id: true, titulo: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Registro não encontrado." },
        { status: 404 }
      );
    }

    await prisma.studentOccurrence.delete({ where: { id: occurrenceId } });
    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "occurrence.delete",
      resource: "occurrence",
      resourceId: occurrenceId,
      details: { titulo: existing.titulo },
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error(
      "DELETE /api/schools/[id]/occurrences/[occurrenceId] error:",
      error
    );
    return NextResponse.json(
      { error: "Erro ao excluir registro." },
      { status: 500 }
    );
  }
}
