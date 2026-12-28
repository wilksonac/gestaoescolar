import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  ensureSeedUsers,
  normalizeAuthRole,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import {
  ALL_STAFF_PERMISSIONS,
  parseStaffPermissions,
} from "@/lib/permissions";
import {
  checkRateLimit,
  clampString,
  getClientIp,
  recordAuditLog,
} from "@/lib/security";

export async function POST(request: Request) {
  try {
    await ensureSeedUsers();

    const ip = getClientIp(request);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corpo da requisição inválido." },
        { status: 400 }
      );
    }

    const email = clampString(
      (body as { email?: unknown }).email,
      160
    ).toLowerCase();
    const password =
      typeof (body as { password?: unknown }).password === "string"
        ? (body as { password: string }).password
        : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Informe e-mail e senha para entrar." },
        { status: 400 }
      );
    }

    // Rate limit per IP and per email (10 attempts per 5 minutes)
    const ipLimit = checkRateLimit(`login:ip:${ip}`, 20, 5 * 60 * 1000);
    const emailLimit = checkRateLimit(
      `login:email:${ip}:${email}`,
      10,
      5 * 60 * 1000
    );
    if (!ipLimit.allowed || !emailLimit.allowed) {
      const retryAfter = Math.max(
        ipLimit.retryAfterSec,
        emailLimit.retryAfterSec
      );
      return NextResponse.json(
        {
          error: `Muitas tentativas de login. Aguarde ${retryAfter}s e tente novamente.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfter) },
        }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        nome: true,
        cargo: true,
        passwordHash: true,
        mustChangePassword: true,
        role: true,
        isSchoolAdmin: true,
        permissions: true,
        schoolId: true,
        studentId: true,
        ativo: true,
      },
    });

    const valid =
      Boolean(user) &&
      Boolean(user?.ativo) &&
      verifyPassword(password, user!.passwordHash);

    if (!valid || !user) {
      await recordAuditLog({
        schoolId: user?.schoolId ?? null,
        userId: user?.id ?? null,
        action: "auth.login_failed",
        resource: "user",
        resourceId: user?.id ?? null,
        details: { email },
        ipAddress: ip,
      });
      return NextResponse.json(
        { error: "E-mail ou senha inválidos." },
        { status: 401 }
      );
    }

    // If responsavel's linked student was removed (e.g. after demo reset), re-link to first active student in school
    let studentId = user.studentId;
    if (user.role === "responsavel" && user.schoolId) {
      const validStudent = studentId
        ? await prisma.student.findFirst({
            where: { id: studentId, schoolId: user.schoolId },
            select: { id: true },
          })
        : null;
      if (!validStudent) {
        const fallback = await prisma.student.findFirst({
          where: { schoolId: user.schoolId, status: "ativo" },
          orderBy: { nome: "asc" },
          select: { id: true },
        });
        if (fallback) {
          studentId = fallback.id;
          await prisma.user.update({
            where: { id: user.id },
            data: { studentId: fallback.id },
          });
        }
      }
    }

    const { token, expiresAt } = await createSession(user.id, request);

    await recordAuditLog({
      schoolId: user.schoolId,
      userId: user.id,
      action: "auth.login",
      resource: "session",
      details: { role: user.role },
      ipAddress: ip,
    });

    const role = normalizeAuthRole(user.role);
    const isSchoolAdmin =
      role === "admin" || (role === "direcao" && user.isSchoolAdmin);
    const permissions = isSchoolAdmin
      ? [...ALL_STAFF_PERMISSIONS]
      : parseStaffPermissions(user.permissions);

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        nome: user.nome,
        cargo: user.cargo ?? null,
        role,
        isSchoolAdmin,
        mustChangePassword: Boolean(user.mustChangePassword),
        permissions,
        schoolId: user.schoolId,
        studentId,
      },
    });

    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (error) {
    console.error("POST /api/auth/login error:", error);
    return NextResponse.json(
      { error: "Erro ao processar login." },
      { status: 500 }
    );
  }
}
