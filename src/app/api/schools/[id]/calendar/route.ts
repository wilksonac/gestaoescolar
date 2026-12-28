import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  CalendarEventCategory,
  CalendarEventRecord,
  ensureSeedAcademicData,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import { clampOptionalString, clampString } from "@/lib/security";

function normalizeEventType(value: unknown): CalendarEventCategory {
  if (
    value === "pedagogico" ||
    value === "financeiro" ||
    value === "reuniao" ||
    value === "evento" ||
    value === "feriado"
  ) {
    return value;
  }
  return "evento";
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

    const rows = await prisma.calendarEvent.findMany({
      where: { schoolId },
      orderBy: [{ data: "asc" }, { createdAt: "asc" }],
    });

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

    return NextResponse.json({ events });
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
        publico: clampString(body.publico, 120) || "Todas as turmas",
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
