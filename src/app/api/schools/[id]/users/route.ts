import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireSchoolAccess } from "@/lib/auth";
import {
  ALL_STAFF_PERMISSIONS,
  parseStaffPermissions,
} from "@/lib/permissions";
import {
  checkRateLimit,
  clampOptionalString,
  clampString,
  getClientIp,
  recordAuditLog,
} from "@/lib/security";

function serializeSchoolUser(u: {
  id: string;
  email: string;
  nome: string;
  cargo: string | null;
  role: string;
  isSchoolAdmin: boolean;
  permissions: string;
  schoolId: string | null;
  studentId: string | null;
  ativo: boolean;
  createdAt: Date;
  student: { id: string; nome: string; matricula: string } | null;
}) {
  return {
    id: u.id,
    email: u.email,
    nome: u.nome,
    cargo: u.cargo,
    role: u.role,
    isSchoolAdmin: u.role === "direcao" && u.isSchoolAdmin,
    permissions:
      u.role === "direcao" && u.isSchoolAdmin
        ? [...ALL_STAFF_PERMISSIONS]
        : parseStaffPermissions(u.permissions),
    schoolId: u.schoolId,
    studentId: u.studentId,
    studentName: u.student?.nome ?? null,
    studentMatricula: u.student?.matricula ?? null,
    ativo: u.ativo,
    createdAt: u.createdAt.toISOString(),
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requireSchoolAdmin: true,
    });
    if ("error" in access) return access.error;

    const users = await prisma.user.findMany({
      where: { schoolId },
      select: {
        id: true,
        email: true,
        nome: true,
        cargo: true,
        role: true,
        isSchoolAdmin: true,
        permissions: true,
        schoolId: true,
        studentId: true,
        ativo: true,
        createdAt: true,
        student: {
          select: { id: true, nome: true, matricula: true },
        },
      },
      orderBy: [{ isSchoolAdmin: "desc" }, { role: "asc" }, { nome: "asc" }],
    });

    return NextResponse.json({
      users: users.map(serializeSchoolUser),
    });
  } catch (error) {
    console.error("GET /api/schools/[id]/users error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar usuários da escola." },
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
      requireSchoolAdmin: true,
    });
    if ("error" in access) return access.error;

    const rl = checkRateLimit(`users:create:${access.user.id}`, 30, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitos cadastros em pouco tempo. Aguarde." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const body = await request.json();
    const nome = clampString(body.nome, 140);
    const email = clampString(body.email, 160).toLowerCase();
    const cargo = clampOptionalString(body.cargo, 100);
    const password = typeof body.password === "string" ? body.password : "";

    if (!nome || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Informe um nome e e-mail válidos." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "A senha inicial deve ter no mínimo 8 caracteres." },
        { status: 400 }
      );
    }

    if (body.role === "professor") {
      return NextResponse.json(
        {
          error:
            "Professores devem ser cadastrados pelo módulo Professores, que cria automaticamente o acesso.",
        },
        { status: 400 }
      );
    }

    // Global "admin" cannot be created through school user management
    const role =
      body.role === "direcao" || body.role === "responsavel"
        ? body.role
        : "direcao";

    const isSchoolAdmin = role === "direcao" && Boolean(body.isSchoolAdmin);
    const permissions =
      role === "direcao"
        ? isSchoolAdmin
          ? [...ALL_STAFF_PERMISSIONS]
          : parseStaffPermissions(body.permissions)
        : [];

    if (role === "direcao" && !isSchoolAdmin && permissions.length === 0) {
      return NextResponse.json(
        {
          error:
            "Selecione pelo menos um módulo de permissão para o colaborador da Direção.",
        },
        { status: 400 }
      );
    }

    let studentId: string | null = null;
    if (role === "responsavel") {
      const requestedStudentId = clampString(body.studentId, 80);
      if (!requestedStudentId) {
        return NextResponse.json(
          { error: "Selecione o aluno vinculado ao responsável." },
          { status: 400 }
        );
      }
      const validStudent = await prisma.student.findFirst({
        where: { id: requestedStudentId, schoolId },
        select: { id: true },
      });
      if (!validStudent) {
        return NextResponse.json(
          { error: "Aluno não encontrado nesta escola." },
          { status: 404 }
        );
      }
      studentId = validStudent.id;
    }

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Já existe um usuário cadastrado com o e-mail "${email}".` },
        { status: 409 }
      );
    }

    const created = await prisma.user.create({
      data: {
        email,
        nome,
        cargo,
        passwordHash: hashPassword(password),
        mustChangePassword: body.mustChangePassword !== false,
        role,
        isSchoolAdmin,
        permissions: JSON.stringify(permissions),
        schoolId,
        studentId,
        ativo: true,
      },
      select: {
        id: true,
        email: true,
        nome: true,
        cargo: true,
        role: true,
        isSchoolAdmin: true,
        permissions: true,
        schoolId: true,
        studentId: true,
        ativo: true,
        createdAt: true,
        student: {
          select: { id: true, nome: true, matricula: true },
        },
      },
    });

    // When creating a professor user, ensure a matching Teacher record exists so they appear in Professors & Allocation
    if (role === "professor") {
      const existingTeacher = await prisma.teacher.findFirst({
        where: {
          schoolId,
          OR: [{ email }, { nome }],
        },
        select: { id: true },
      });
      if (!existingTeacher) {
        const rawSubjects = cargo
          ? cargo
              .split(/[,;/]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
        const isPolivalente =
          rawSubjects.length === 0 ||
          rawSubjects.some((s) => s.toLowerCase().includes("polivalente"));
        await prisma.teacher.create({
          data: {
            schoolId,
            nome,
            email,
            formacao: cargo,
            tipoAtuacao: isPolivalente ? "polivalente" : "disciplinas",
            disciplinas: JSON.stringify(
              isPolivalente ? [] : rawSubjects
            ),
            cargaHoraria: 20,
            status: "ativo",
          },
        });
      }
    }

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "user.create",
      resource: "user",
      resourceId: created.id,
      details: { email, role, isSchoolAdmin, permissions },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(
      { user: serializeSchoolUser(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/schools/[id]/users error:", error);
    return NextResponse.json(
      { error: "Erro ao cadastrar usuário." },
      { status: 500 }
    );
  }
}
