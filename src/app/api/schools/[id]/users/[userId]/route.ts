import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireSchoolAccess } from "@/lib/auth";
import {
  ALL_STAFF_PERMISSIONS,
  parseStaffPermissions,
} from "@/lib/permissions";
import {
  clampOptionalString,
  clampString,
  getClientIp,
  recordAuditLog,
} from "@/lib/security";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; userId: string }> }
) {
  try {
    const { id: schoolId, userId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requireSchoolAdmin: true,
    });
    if ("error" in access) return access.error;

    const existing = await prisma.user.findFirst({
      where: { id: userId, schoolId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Usuário não encontrado nesta escola." },
        { status: 404 }
      );
    }

    const body = await request.json();

    const nextRole =
      body.role === "direcao" ||
      body.role === "professor" ||
      body.role === "responsavel"
        ? body.role
        : existing.role;

    const nextIsSchoolAdmin =
      nextRole === "direcao"
        ? body.isSchoolAdmin !== undefined
          ? Boolean(body.isSchoolAdmin)
          : existing.isSchoolAdmin
        : false;

    const nextAtivo =
      body.ativo !== undefined ? Boolean(body.ativo) : existing.ativo;

    // Prevent locking out the school by removing/deactivating the last active superuser
    if (
      existing.role === "direcao" &&
      existing.isSchoolAdmin &&
      existing.ativo &&
      (!nextIsSchoolAdmin || !nextAtivo)
    ) {
      const otherActiveSupers = await prisma.user.count({
        where: {
          schoolId,
          role: "direcao",
          isSchoolAdmin: true,
          ativo: true,
          id: { not: userId },
        },
      });
      if (otherActiveSupers === 0) {
        return NextResponse.json(
          {
            error:
              "Não é possível rebaixar ou desativar o único Superusuário ativo da Direção.",
          },
          { status: 400 }
        );
      }
    }

    const nextPermissions =
      nextRole === "direcao"
        ? nextIsSchoolAdmin
          ? [...ALL_STAFF_PERMISSIONS]
          : body.permissions !== undefined
          ? parseStaffPermissions(body.permissions)
          : parseStaffPermissions(existing.permissions)
        : [];

    if (
      nextRole === "direcao" &&
      !nextIsSchoolAdmin &&
      nextPermissions.length === 0
    ) {
      return NextResponse.json(
        {
          error:
            "Selecione pelo menos um módulo de permissão para o colaborador.",
        },
        { status: 400 }
      );
    }

    let nextStudentId = existing.studentId;
    if (nextRole === "responsavel") {
      if (body.studentId !== undefined) {
        const reqStudentId = clampString(body.studentId, 80);
        if (!reqStudentId) {
          return NextResponse.json(
            { error: "Selecione o aluno vinculado ao responsável." },
            { status: 400 }
          );
        }
        const validStudent = await prisma.student.findFirst({
          where: { id: reqStudentId, schoolId },
          select: { id: true },
        });
        if (!validStudent) {
          return NextResponse.json(
            { error: "Aluno não encontrado nesta escola." },
            { status: 404 }
          );
        }
        nextStudentId = validStudent.id;
      }
    } else {
      nextStudentId = null;
    }

    const updateData: {
      nome?: string;
      cargo?: string | null;
      role: string;
      isSchoolAdmin: boolean;
      permissions: string;
      studentId: string | null;
      ativo: boolean;
      passwordHash?: string;
      mustChangePassword?: boolean;
    } = {
      role: nextRole,
      isSchoolAdmin: nextIsSchoolAdmin,
      permissions: JSON.stringify(nextPermissions),
      studentId: nextStudentId,
      ativo: nextAtivo,
    };

    const nextNome = clampString(body.nome, 140);
    if (nextNome) updateData.nome = nextNome;
    if (body.cargo !== undefined) {
      updateData.cargo = clampOptionalString(body.cargo, 100);
    }

    let passwordChanged = false;
    if (typeof body.password === "string" && body.password.length > 0) {
      if (body.password.length < 8) {
        return NextResponse.json(
          { error: "A nova senha deve ter no mínimo 8 caracteres." },
          { status: 400 }
        );
      }
      updateData.passwordHash = hashPassword(body.password);
      updateData.mustChangePassword = true;
      passwordChanged = true;
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: updateData,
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

    // Revoke active sessions if deactivated or password was reset
    if (!nextAtivo || passwordChanged) {
      await prisma.session.deleteMany({ where: { userId } });
    }

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "user.update",
      resource: "user",
      resourceId: userId,
      details: {
        role: nextRole,
        isSchoolAdmin: nextIsSchoolAdmin,
        ativo: nextAtivo,
        passwordChanged,
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({
      user: {
        id: updated.id,
        email: updated.email,
        nome: updated.nome,
        cargo: updated.cargo,
        role: updated.role,
        isSchoolAdmin: updated.role === "direcao" && updated.isSchoolAdmin,
        permissions:
          updated.role === "direcao" && updated.isSchoolAdmin
            ? [...ALL_STAFF_PERMISSIONS]
            : parseStaffPermissions(updated.permissions),
        schoolId: updated.schoolId,
        studentId: updated.studentId,
        studentName: updated.student?.nome ?? null,
        studentMatricula: updated.student?.matricula ?? null,
        ativo: updated.ativo,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("PATCH /api/schools/[id]/users/[userId] error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar usuário." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; userId: string }> }
) {
  try {
    const { id: schoolId, userId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requireSchoolAdmin: true,
    });
    if ("error" in access) return access.error;

    if (access.user.id === userId) {
      return NextResponse.json(
        { error: "Você não pode excluir a própria conta logada." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: { id: userId, schoolId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Usuário não encontrado nesta escola." },
        { status: 404 }
      );
    }

    if (existing.role === "direcao" && existing.isSchoolAdmin) {
      const otherActiveSupers = await prisma.user.count({
        where: {
          schoolId,
          role: "direcao",
          isSchoolAdmin: true,
          ativo: true,
          id: { not: userId },
        },
      });
      if (otherActiveSupers === 0) {
        return NextResponse.json(
          {
            error:
              "Não é possível excluir o único Superusuário ativo da Direção.",
          },
          { status: 400 }
        );
      }
    }

    await prisma.user.delete({ where: { id: userId } });

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "user.delete",
      resource: "user",
      resourceId: userId,
      details: { email: existing.email, role: existing.role },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/schools/[id]/users/[userId] error:", error);
    return NextResponse.json(
      { error: "Erro ao excluir usuário." },
      { status: 500 }
    );
  }
}
