import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ALL_FEATURE_KEYS,
  detectPlanPreset,
  FeatureKey,
} from "@/lib/modules";
import { serializeSchool } from "@/lib/seedSchools";
import { requireAdmin, requireSchoolAccess } from "@/lib/auth";
import {
  clampString,
  getClientIp,
  recordAuditLog,
  validateHttpsUrl,
} from "@/lib/security";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const access = await requireSchoolAccess(request, id);
    if ("error" in access) return access.error;
    return NextResponse.json({ school: serializeSchool(access.school) });
  } catch (error) {
    console.error("GET /api/schools/[id] error:", error);
    return NextResponse.json(
      { error: "Erro ao buscar escola." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin(request);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const existing = await prisma.school.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Escola não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const updateData: {
      nome?: string;
      cidade?: string;
      planPreset?: string;
      enabledModules?: string;
      studentLimit?: number;
      limitPolicy?: string;
      whatsappQuota?: number;
      customDomain?: string | null;
      logoUrl?: string | null;
      primaryColor?: string;
    } = {};

    if (typeof body.nome === "string" && body.nome.trim()) {
      updateData.nome = clampString(body.nome, 120);
    }
    if (typeof body.cidade === "string" && body.cidade.trim()) {
      updateData.cidade = clampString(body.cidade, 160);
    }
    if (Array.isArray(body.enabledModules)) {
      const valid: FeatureKey[] = body.enabledModules.filter(
        (m: unknown): m is FeatureKey =>
          ALL_FEATURE_KEYS.includes(m as FeatureKey)
      );
      if (!valid.includes("academico")) {
        valid.unshift("academico");
      }
      const unique: FeatureKey[] = Array.from(new Set(valid));
      updateData.enabledModules = JSON.stringify(unique);
      updateData.planPreset =
        typeof body.planPreset === "string" && body.planPreset
          ? body.planPreset
          : detectPlanPreset(unique);
    }
    if (typeof body.studentLimit === "number" && body.studentLimit >= 10) {
      updateData.studentLimit = Math.round(body.studentLimit);
    }
    if (body.limitPolicy === "alert" || body.limitPolicy === "block") {
      updateData.limitPolicy = body.limitPolicy;
    }
    if (typeof body.whatsappQuota === "number" && body.whatsappQuota >= 0) {
      updateData.whatsappQuota = Math.round(body.whatsappQuota);
    }
    if (body.customDomain !== undefined) {
      const cleaned =
        typeof body.customDomain === "string"
          ? body.customDomain
              .trim()
              .toLowerCase()
              .replace(/^https?:\/\//, "")
              .replace(/\/.*$/, "")
              .replace(/:\d+$/, "")
              .replace(/\.$/, "")
          : "";
      if (!cleaned) {
        updateData.customDomain = null;
      } else {
        const dup = await prisma.school.findFirst({
          where: { customDomain: cleaned, id: { not: id } },
          select: { id: true, nome: true },
        });
        if (dup) {
          return NextResponse.json(
            {
              error: `O domínio "${cleaned}" já está vinculado à escola "${dup.nome}".`,
            },
            { status: 409 }
          );
        }
        updateData.customDomain = cleaned;
      }
    }
    if (body.logoUrl !== undefined) {
      const checked = validateHttpsUrl(body.logoUrl, 500);
      if (!checked.valid) {
        return NextResponse.json(
          { error: "URL do logotipo inválida. Use apenas links HTTPS válidos." },
          { status: 400 }
        );
      }
      updateData.logoUrl = checked.value;
    }
    if (
      typeof body.primaryColor === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(body.primaryColor.trim())
    ) {
      updateData.primaryColor = body.primaryColor.trim().toLowerCase();
    }

    const updated = await prisma.school.update({
      where: { id },
      data: updateData,
    });

    await recordAuditLog({
      schoolId: id,
      userId: auth.user.id,
      action: "school.update",
      resource: "school",
      resourceId: id,
      details: { fields: Object.keys(updateData) },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ school: serializeSchool(updated) });
  } catch (error) {
    console.error("PATCH /api/schools/[id] error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar escola." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin(request);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const existing = await prisma.school.findUnique({
      where: { id },
      select: { id: true, nome: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Escola não encontrada." },
        { status: 404 }
      );
    }
    const total = await prisma.school.count();
    if (total <= 1) {
      return NextResponse.json(
        { error: "É necessário manter pelo menos uma escola cadastrada." },
        { status: 400 }
      );
    }

    await prisma.school.delete({ where: { id } });

    await recordAuditLog({
      userId: auth.user.id,
      action: "school.delete",
      resource: "school",
      resourceId: id,
      details: { nome: existing.nome },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/schools/[id] error:", error);
    return NextResponse.json(
      { error: "Erro ao remover escola." },
      { status: 500 }
    );
  }
}
