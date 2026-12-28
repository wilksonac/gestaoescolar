import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { clampString } from "@/lib/security";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; ruleId: string }> }
) {
  try {
    const { id: schoolId, ruleId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "whatsapp",
      requiredPermission: "whatsapp",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.whatsappRule.findFirst({
      where: { id: ruleId, schoolId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Regra não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const nextTitulo = clampString(body.titulo, 120);
    const nextTemplate = clampString(body.template, 1000);
    const updated = await prisma.whatsappRule.update({
      where: { id: ruleId },
      data: {
        ativo: typeof body.ativo === "boolean" ? body.ativo : existing.ativo,
        titulo: nextTitulo || existing.titulo,
        template: nextTemplate || existing.template,
      },
    });

    return NextResponse.json({ rule: updated });
  } catch (error) {
    console.error("PATCH /api/schools/[id]/whatsapp/rules/[ruleId] error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar regra da régua." },
      { status: 500 }
    );
  }
}
