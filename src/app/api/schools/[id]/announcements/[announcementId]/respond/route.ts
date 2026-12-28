import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requireSchoolAccess,
  resolveRequestedGuardianStudentId,
} from "@/lib/auth";
import { clampOptionalString, clampString } from "@/lib/security";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; announcementId: string }> }
) {
  try {
    const { id: schoolId, announcementId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao", "responsavel"],
      requiredFeature: "comunicados",
    });
    if ("error" in access) return access.error;

    const announcement = await prisma.announcement.findFirst({
      where: { id: announcementId, schoolId },
    });
    if (!announcement) {
      return NextResponse.json(
        { error: "Comunicado não encontrado." },
        { status: 404 }
      );
    }

    const body = await request.json();
    // Enforce family-scoped studentId & signer identity for responsavel (supports multiple children, prevents IDOR/spoofing)
    const studentId =
      access.user.role === "responsavel"
        ? await resolveRequestedGuardianStudentId(
            schoolId,
            access.user,
            clampString(body.studentId, 80)
          )
        : clampString(body.studentId, 80);
    if (!studentId || studentId === "__none__") {
      return NextResponse.json(
        { error: "Aluno é obrigatório para registrar a confirmação." },
        { status: 400 }
      );
    }

    const student = await prisma.student.findFirst({
      where: { id: studentId, schoolId },
      select: { id: true, guardianName: true },
    });
    if (!student) {
      return NextResponse.json(
        { error: "Aluno não encontrado nesta escola." },
        { status: 404 }
      );
    }

    const action = body.action === "authorize" || body.action === "decline"
      ? body.action
      : "read";

    const now = new Date();
    const signedBy =
      access.user.role === "responsavel"
        ? access.user.nome
        : clampString(body.signedBy, 140) || student.guardianName;
    const observacao = clampOptionalString(body.observacao, 500);

    const updateData: {
      readAt: Date;
      authStatus?: string;
      signedBy?: string;
      signedAt?: Date;
      observacao?: string | null;
    } = {
      readAt: now,
    };

    if (action === "authorize") {
      updateData.authStatus = "autorizado";
      updateData.signedBy = signedBy;
      updateData.signedAt = now;
      updateData.observacao = observacao;
    } else if (action === "decline") {
      updateData.authStatus = "recusado";
      updateData.signedBy = signedBy;
      updateData.signedAt = now;
      updateData.observacao = observacao;
    }

    const saved = await prisma.announcementResponse.upsert({
      where: {
        announcementId_studentId: {
          announcementId,
          studentId,
        },
      },
      update: updateData,
      create: {
        announcementId,
        studentId,
        ...updateData,
      },
    });

    return NextResponse.json({ response: saved });
  } catch (error) {
    console.error(
      "POST /api/schools/[id]/announcements/[announcementId]/respond error:",
      error
    );
    return NextResponse.json(
      { error: "Erro ao registrar resposta da família." },
      { status: 500 }
    );
  }
}
