import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ensureSeedAcademicData,
  normalizeTeacherStatus,
  normalizeTeacherType,
  serializeTeacher,
} from "@/lib/academic";
import { provisionUserAccount, requireSchoolAccess } from "@/lib/auth";
import { getClientIp } from "@/lib/security";
import { formatPhoneBR, isValidPhoneBR } from "@/lib/masks";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao", "professor"],
      requiredFeature: "professores",
      requiredPermission: ["professores", "alunos"],
    });
    if ("error" in access) return access.error;

    await ensureSeedAcademicData(schoolId);

    const [teachers, classrooms] = await Promise.all([
      prisma.teacher.findMany({
        where: { schoolId },
        orderBy: [{ status: "asc" }, { nome: "asc" }],
      }),
      prisma.classroom.findMany({
        where: { schoolId },
        select: {
          id: true,
          nome: true,
          etapa: true,
          turno: true,
          teachingModel: true,
          regentTeacherName: true,
          subjectAssignments: true,
        },
      }),
    ]);

    return NextResponse.json({
      teachers: teachers.map((t) => serializeTeacher(t, classrooms)),
    });
  } catch (error) {
    console.error("GET /api/schools/[id]/teachers error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar professores da escola." },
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
      requiredFeature: "professores",
      requiredPermission: "professores",
    });
    if ("error" in access) return access.error;

    const body = await request.json();
    const nome = typeof body.nome === "string" ? body.nome.trim() : "";
    if (!nome) {
      return NextResponse.json(
        { error: "O nome do professor é obrigatório." },
        { status: 400 }
      );
    }

    const tipoAtuacao = normalizeTeacherType(body.tipoAtuacao);
    const status = normalizeTeacherStatus(body.status);
    const cargaHoraria =
      typeof body.cargaHoraria === "number" && body.cargaHoraria >= 1
        ? Math.min(60, Math.round(body.cargaHoraria))
        : 20;

    const disciplinas = Array.isArray(body.disciplinas)
      ? Array.from(
          new Set(
            body.disciplinas
              .filter((d: unknown): d is string => typeof d === "string")
              .map((d: string) => d.trim())
              .filter((d: string) => d.length > 0)
          )
        )
      : [];

    const rawTelefone =
      typeof body.telefone === "string" ? body.telefone.trim() : "";
    if (rawTelefone && !isValidPhoneBR(rawTelefone)) {
      return NextResponse.json(
        { error: "Telefone inválido. Informe DDD + número (10 ou 11 dígitos)." },
        { status: 400 }
      );
    }

    const created = await prisma.teacher.create({
      data: {
        schoolId,
        nome,
        email:
          typeof body.email === "string" && body.email.trim()
            ? body.email.trim()
            : null,
        telefone: rawTelefone ? formatPhoneBR(rawTelefone) : null,
        formacao:
          typeof body.formacao === "string" && body.formacao.trim()
            ? body.formacao.trim()
            : null,
        tipoAtuacao,
        disciplinas: JSON.stringify(disciplinas),
        cargaHoraria,
        status,
        observacoes:
          typeof body.observacoes === "string" && body.observacoes.trim()
            ? body.observacoes.trim()
            : null,
      },
    });

    const classrooms = await prisma.classroom.findMany({
      where: { schoolId },
      select: {
        id: true,
        nome: true,
        etapa: true,
        turno: true,
        teachingModel: true,
        regentTeacherName: true,
        subjectAssignments: true,
      },
    });

    const generatedCredentials =
      body.createTeacherLogin === false
        ? null
        : await provisionUserAccount({
            schoolId,
            schoolSlug: access.school.slug,
            nome: created.nome,
            email: created.email,
            fallbackPrefix: `prof.${created.nome}`,
            role: "professor",
            cargo:
              created.formacao ||
              (created.tipoAtuacao === "polivalente"
                ? "Professor Polivalente"
                : "Professor de Disciplinas"),
            createdByUserId: access.user.id,
            ipAddress: getClientIp(request),
          });

    return NextResponse.json(
      {
        teacher: serializeTeacher(created, classrooms),
        generatedCredentials,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/schools/[id]/teachers error:", error);
    return NextResponse.json(
      { error: "Erro ao cadastrar professor." },
      { status: 500 }
    );
  }
}
