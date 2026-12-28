import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ALL_FEATURE_KEYS,
  detectPlanPreset,
  FeatureKey,
} from "@/lib/modules";
import { ensureSeedAcademicData } from "@/lib/academic";
import { ensureSeedSchools, serializeSchool } from "@/lib/seedSchools";
import { requireAdmin, requireAuth } from "@/lib/auth";
import {
  checkRateLimit,
  clampString,
  getClientIp,
  recordAuditLog,
} from "@/lib/security";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeDomain(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
  if (!cleaned || cleaned === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if ("error" in auth) return auth.error;
    const { user } = auth;

    await ensureSeedSchools();

    if (user.role !== "admin") {
      if (!user.schoolId) {
        return NextResponse.json({
          schools: [],
          matchedSchoolId: null,
          lockedByDomain: false,
          activeDomain: null,
        });
      }
      const ownSchool = await prisma.school.findUnique({
        where: { id: user.schoolId },
      });
      return NextResponse.json({
        schools: ownSchool ? [serializeSchool(ownSchool)] : [],
        matchedSchoolId: ownSchool?.id ?? null,
        lockedByDomain: Boolean(ownSchool?.customDomain),
        activeDomain: ownSchool?.customDomain ?? null,
      });
    }

    const schools = await prisma.school.findMany({
      orderBy: { createdAt: "asc" },
    });

    const headerHost = normalizeDomain(request.headers.get("host"));
    const lookupDomain = headerHost;

    let matchedSchoolId: string | null = null;
    if (lookupDomain) {
      const matched = schools.find(
        (s) => s.customDomain && normalizeDomain(s.customDomain) === lookupDomain
      );
      if (matched) {
        matchedSchoolId = matched.id;
      }
    }

    const visibleSchools = matchedSchoolId
      ? schools.filter((s) => s.id === matchedSchoolId)
      : schools;

    return NextResponse.json({
      schools: visibleSchools.map(serializeSchool),
      matchedSchoolId,
      lockedByDomain: Boolean(matchedSchoolId),
      activeDomain: matchedSchoolId ? lookupDomain : null,
    });
  } catch (error) {
    console.error("GET /api/schools error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar escolas do banco de dados." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin(request);
    if ("error" in auth) return auth.error;

    const ip = getClientIp(request);
    const rl = checkRateLimit(`schools:create:${auth.user.id}`, 15, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas criações de escola em pouco tempo. Aguarde." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const body = await request.json();
    const nome = clampString(body.nome, 120);
    const cidade = clampString(body.cidade, 160) || "Unidade Principal";

    if (!nome) {
      return NextResponse.json(
        { error: "O nome da escola é obrigatório." },
        { status: 400 }
      );
    }

    const rawModules: FeatureKey[] = Array.isArray(body.enabledModules)
      ? body.enabledModules.filter((m: unknown): m is FeatureKey =>
          ALL_FEATURE_KEYS.includes(m as FeatureKey)
        )
      : ["academico", "professores"];

    if (!rawModules.includes("academico")) {
      rawModules.unshift("academico");
    }

    const uniqueModules = Array.from(new Set(rawModules));
    const planPreset =
      typeof body.planPreset === "string" && body.planPreset
        ? body.planPreset
        : detectPlanPreset(uniqueModules);

    const studentLimit =
      typeof body.studentLimit === "number" && body.studentLimit >= 10
        ? Math.round(body.studentLimit)
        : 300;

    const limitPolicy = body.limitPolicy === "block" ? "block" : "alert";

    const whatsappQuota =
      typeof body.whatsappQuota === "number" && body.whatsappQuota >= 0
        ? Math.round(body.whatsappQuota)
        : uniqueModules.includes("whatsapp")
        ? Math.round(studentLimit * 3.3)
        : 0;

    const baseSlug = slugify(nome) || "escola";
    const uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

    const created = await prisma.school.create({
      data: {
        slug: uniqueSlug,
        nome,
        cidade,
        planPreset,
        enabledModules: JSON.stringify(uniqueModules),
        studentLimit,
        activeStudentsCount: 0,
        limitPolicy,
        whatsappQuota,
      },
    });

    if (body.seedDemoData !== false) {
      await ensureSeedAcademicData(created.id);
    }

    const hydrated =
      (await prisma.school.findUnique({ where: { id: created.id } })) ?? created;

    await recordAuditLog({
      schoolId: created.id,
      userId: auth.user.id,
      action: "school.create",
      resource: "school",
      resourceId: created.id,
      details: { nome, planPreset, studentLimit },
      ipAddress: ip,
    });

    return NextResponse.json(
      { school: serializeSchool(hydrated) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/schools error:", error);
    return NextResponse.json(
      { error: "Erro ao criar escola." },
      { status: 500 }
    );
  }
}
