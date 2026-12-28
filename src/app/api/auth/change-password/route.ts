import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  hashPassword,
  hashSessionToken,
  parseCookieHeader,
  requireAuth,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import { getClientIp, recordAuditLog } from "@/lib/security";

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if ("error" in auth) return auth.error;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corpo da requisição inválido." },
        { status: 400 }
      );
    }

    const currentPassword =
      typeof (body as { currentPassword?: unknown }).currentPassword === "string"
        ? (body as { currentPassword: string }).currentPassword
        : "";
    const newPassword =
      typeof (body as { newPassword?: unknown }).newPassword === "string"
        ? (body as { newPassword: string }).newPassword
        : "";

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: "Informe a senha atual e a nova senha." },
        { status: 400 }
      );
    }

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "A nova senha deve ter no mínimo 8 caracteres." },
        { status: 400 }
      );
    }

    if (newPassword === currentPassword) {
      return NextResponse.json(
        { error: "A nova senha deve ser diferente da senha temporária atual." },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { id: true, passwordHash: true, schoolId: true },
    });
    if (!dbUser || !verifyPassword(currentPassword, dbUser.passwordHash)) {
      return NextResponse.json(
        { error: "A senha atual informada está incorreta." },
        { status: 401 }
      );
    }

    await prisma.user.update({
      where: { id: dbUser.id },
      data: {
        passwordHash: hashPassword(newPassword),
        mustChangePassword: false,
      },
    });

    // Keep current session active, revoke all other sessions of this user
    const rawToken = parseCookieHeader(
      request.headers.get("cookie"),
      SESSION_COOKIE_NAME
    );
    const currentHash = rawToken ? hashSessionToken(rawToken) : null;
    await prisma.session.deleteMany({
      where: {
        userId: dbUser.id,
        ...(currentHash ? { tokenHash: { not: currentHash } } : {}),
      },
    });

    await recordAuditLog({
      schoolId: dbUser.schoolId,
      userId: dbUser.id,
      action: "auth.password_changed",
      resource: "user",
      resourceId: dbUser.id,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/auth/change-password error:", error);
    return NextResponse.json(
      { error: "Erro ao alterar senha." },
      { status: 500 }
    );
  }
}
