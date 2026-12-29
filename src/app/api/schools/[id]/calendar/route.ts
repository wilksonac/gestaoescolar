import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  CalendarEventCategory,
  CalendarEventRecord,
  ensureSeedAcademicData,
  parseCalendarCategories,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import { clampOptionalString, clampString } from "@/lib/security";

function normalizeEventType(value: unknown): CalendarEventCategory {
  if (typeof value !== "string") return "evento";
  const cleaned = value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return cleaned || "evento";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      requiredFeature: "calendario",
      requiredPermission: "calendario",
    });
    if ("error" in access) return access.error;

    await ensureSeedAcademicData(schoolId);

    const [rows, schoolMeta] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: { schoolId },
        orderBy: [{ data: "asc" }, { createdAt: "asc" }],
      }),
      prisma.school.findUnique({
        where: { id: schoolId },
        select: { calendarCategories: true },
      }),
    ]);

    const events: CalendarEventRecord[] = rows.map((r) => ({
      id: r.id,
      schoolId: r.schoolId,
      titulo: r.titulo,
      data: r.data,
      horario: r.horario,
      tipo: normalizeEventType(r.tipo),
      detalhe: r.detalhe,
      publico: r.publico,
      createdBy: r.createdBy,
      createdAt: r.createdAt.toISOString(),
    }));

    const categories = parseCalendarCategories(schoolMeta?.calendarCategories);

    return NextResponse.json({ events, categories });
  } catch (error) {
    console.error("GET /api/schools/[id]/calendar error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar calendário escolar." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "calendario",
      requiredPermission: "calendario",
    });
    if ("error" in access) return access.error;

    const body = await request.json();
    const titulo = clampString(body.titulo, 160);
    const data = clampString(body.data, 20);

    if (!titulo || !data) {
      return NextResponse.json(
        { error: "Título e data do evento são obrigatórios." },
        { status: 400 }
      );
    }

    const created = await prisma.calendarEvent.create({
      data: {
        schoolId,
        titulo,
        data,
        horario: clampOptionalString(body.horario, 40),
        tipo: normalizeEventType(body.tipo),
        detalhe: clampOptionalString(body.detalhe, 1000),
        publico: clampString(body.publico, 240) || "Todas as turmas",
        createdBy: clampString(body.createdBy, 120) || access.user.nome,
      },
    });

    return NextResponse.json({ event: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/schools/[id]/calendar error:", error);
    return NextResponse.json(
      { error: "Erro ao criar evento no calendário." },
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
      requiredFeature: "calendario",
      requiredPermission: "calendario",
    });
    if ("error" in access) return access.error;

    const body = await request.json();
    if (!Array.isArray(body.categories) || body.categories.length === 0) {
      return NextResponse.json(
        { error: "Mantenha pelo menos uma categoria no calendário." },
        { status: 400 }
      );
    }

    const categories = parseCalendarCategories(JSON.stringify(body.categories));

    await prisma.school.update({
      where: { id: schoolId },
      data: { calendarCategories: JSON.stringify(categories) },
    });

    return NextResponse.json({ categories });
  } catch (error) {
    console.error("PUT /api/schools/[id]/calendar error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar categorias do calendário." },
      { status: 500 }
    );
  }
}
