import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  normalizeTeacherStatus,
  normalizeTeacherType,
  parseSubjectAssignments,
  serializeTeacher,
} from "@/lib/academic";
import { requireSchoolAccess } from "@/lib/auth";
import { getClientIp, recordAuditLog } from "@/lib/security";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; teacherId: string }> }
) {
  try {
    const { id: schoolId, teacherId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "professores",
      requiredPermission: "professores",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.teacher.findFirst({
      where: { id: teacherId, schoolId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Professor não encontrado." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const nome =
      typeof body.nome === "string" && body.nome.trim()
        ? body.nome.trim()
        : existing.nome;

    const tipoAtuacao =
      body.tipoAtuacao !== undefined
        ? normalizeTeacherType(body.tipoAtuacao)
        : normalizeTeacherType(existing.tipoAtuacao);

    const status =
      body.status !== undefined
        ? normalizeTeacherStatus(body.status)
        : normalizeTeacherStatus(existing.status);

    const cargaHoraria =
      typeof body.cargaHoraria === "number" && body.cargaHoraria >= 1
        ? Math.min(60, Math.round(body.cargaHoraria))
        : existing.cargaHoraria;

    const disciplinas = Array.isArray(body.disciplinas)
      ? JSON.stringify(
          Array.from(
            new Set(
              body.disciplinas
                .filter((d: unknown): d is string => typeof d === "string")
                .map((d: string) => d.trim())
                .filter((d: string) => d.length > 0)
            )
          )
        )
      : existing.disciplinas;

    const updated = await prisma.teacher.update({
      where: { id: teacherId },
      data: {
        nome,
        email:
          body.email !== undefined
            ? typeof body.email === "string" && body.email.trim()
              ? body.email.trim()
              : null
            : existing.email,
        telefone:
          body.telefone !== undefined
            ? typeof body.telefone === "string" && body.telefone.trim()
              ? body.telefone.trim()
              : null
            : existing.telefone,
        formacao:
          body.formacao !== undefined
            ? typeof body.formacao === "string" && body.formacao.trim()
              ? body.formacao.trim()
              : null
            : existing.formacao,
        tipoAtuacao,
        disciplinas,
        cargaHoraria,
        status,
        observacoes:
          body.observacoes !== undefined
            ? typeof body.observacoes === "string" && body.observacoes.trim()
              ? body.observacoes.trim()
              : null
            : existing.observacoes,
      },
    });

    // Keep linked professor user account in sync (nome, email, cargo, ativo)
    const oldEmail = existing.email?.trim().toLowerCase() || null;
    const newEmail = updated.email?.trim().toLowerCase() || null;
    const linkedUser = oldEmail
      ? await prisma.user.findFirst({
          where: { schoolId, role: "professor", email: oldEmail },
        })
      : await prisma.user.findFirst({
          where: { schoolId, role: "professor", nome: existing.nome },
        });

    if (linkedUser) {
      let emailToSave = linkedUser.email;
      if (newEmail && newEmail !== linkedUser.email) {
        const emailTaken = await prisma.user.findUnique({
          where: { email: newEmail },
          select: { id: true },
        });
        if (!emailTaken) {
          emailToSave = newEmail;
        }
      }
      await prisma.user.update({
        where: { id: linkedUser.id },
        data: {
          nome: updated.nome,
          email: emailToSave,
          cargo:
            updated.formacao ||
            (updated.tipoAtuacao === "polivalente"
              ? "Professor Polivalente"
              : "Professor de Disciplinas"),
          ativo: updated.status === "ativo",
        },
      });
    }

    // If the teacher's name changed, keep classroom references in sync
    if (nome !== existing.nome) {
      const oldLower = existing.nome.trim().toLowerCase();
      const classrooms = await prisma.classroom.findMany({
        where: { schoolId },
      });

      for (const c of classrooms) {
        let changed = false;
        let nextRegent = c.regentTeacherName;
        if (
          c.regentTeacherName &&
          c.regentTeacherName.trim().toLowerCase() === oldLower
        ) {
          nextRegent = nome;
          changed = true;
        }

        const subjects = parseSubjectAssignments(c.subjectAssignments);
        const nextSubjects = subjects.map((s) => {
          if (s.professor.trim().toLowerCase() === oldLower) {
            changed = true;
            return { ...s, professor: nome };
          }
          return s;
        });

        if (changed) {
          await prisma.classroom.update({
            where: { id: c.id },
            data: {
              regentTeacherName: nextRegent,
              subjectAssignments: JSON.stringify(nextSubjects),
            },
          });
        }
      }
    }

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

    return NextResponse.json({
      teacher: serializeTeacher(updated, classrooms),
    });
  } catch (error) {
    console.error("PATCH /api/schools/[id]/teachers/[teacherId] error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar professor." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; teacherId: string }> }
) {
  try {
    const { id: schoolId, teacherId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "professores",
      requiredPermission: "professores",
    });
    if ("error" in access) return access.error;

    const existing = await prisma.teacher.findFirst({
      where: { id: teacherId, schoolId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Professor não encontrado." },
        { status: 404 }
      );
    }

    await prisma.teacher.delete({ where: { id: teacherId } });

    // Remove linked professor user account to avoid orphan credentials
    const existingEmail = existing.email?.trim().toLowerCase() || null;
    const linkedUserToDelete = existingEmail
      ? await prisma.user.findFirst({
          where: { schoolId, role: "professor", email: existingEmail },
          select: { id: true },
        })
      : await prisma.user.findFirst({
          where: { schoolId, role: "professor", nome: existing.nome },
          select: { id: true },
        });
    if (linkedUserToDelete) {
      await prisma.user.delete({ where: { id: linkedUserToDelete.id } });
    }

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "teacher.delete",
      resource: "teacher",
      resourceId: teacherId,
      details: { nome: existing.nome },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/schools/[id]/teachers/[teacherId] error:", error);
    return NextResponse.json(
      { error: "Erro ao excluir professor." },
      { status: 500 }
    );
  }
}
