import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { syncSchoolActiveStudentsCount } from "@/lib/academic";
import { provisionUserAccount, requireSchoolAccess } from "@/lib/auth";
import {
  checkRateLimit,
  clampString,
  getClientIp,
  recordAuditLog,
} from "@/lib/security";

const MAX_IMPORT_ROWS = 500;

function normalizeKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

interface ImportRowInput {
  nome?: unknown;
  turma?: unknown;
  matricula?: unknown;
  dataNascimento?: unknown;
  guardianName?: unknown;
  guardianRelation?: unknown;
  guardianPhone?: unknown;
  guardianEmail?: unknown;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      roles: ["admin", "direcao"],
      requiredFeature: "academico",
      requiredPermission: "alunos",
    });
    if ("error" in access) return access.error;
    const { school } = access;

    const rl = checkRateLimit(`students:import:${access.user.id}`, 10, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas importações em sequência. Aguarde um instante." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const body = await request.json().catch(() => null);
    const rawRows: ImportRowInput[] = Array.isArray(body?.rows)
      ? body.rows.slice(0, MAX_IMPORT_ROWS)
      : [];

    if (rawRows.length === 0) {
      return NextResponse.json(
        { error: "Nenhuma linha válida foi enviada para importação." },
        { status: 400 }
      );
    }

    const createGuardianLogins = body?.createGuardianLogins !== false;
    const ip = getClientIp(request);

    const [classrooms, existingStudents] = await Promise.all([
      prisma.classroom.findMany({
        where: { schoolId },
        select: { id: true, nome: true },
      }),
      prisma.student.findMany({
        where: { schoolId },
        select: { matricula: true, status: true },
      }),
    ]);

    const classroomMap = new Map<string, string>();
    for (const c of classrooms) {
      classroomMap.set(normalizeKey(c.nome), c.id);
    }

    const existingMatriculas = new Set(existingStudents.map((s) => s.matricula));
    let activeCount = existingStudents.filter((s) => s.status === "ativo").length;
    let seq = existingStudents.length + 1;

    const nextMatricula = (): string => {
      while (true) {
        const candidate = `${school.anoLetivo}-${String(seq).padStart(4, "0")}`;
        seq += 1;
        if (!existingMatriculas.has(candidate)) {
          existingMatriculas.add(candidate);
          return candidate;
        }
      }
    };

    const errors: Array<{ row: number; nome: string; reason: string }> = [];
    const generatedCredentials: Array<{
      studentName: string;
      guardianName: string;
      email: string;
      temporaryPassword?: string;
      alreadyExisted: boolean;
    }> = [];
    let importedCount = 0;

    for (let i = 0; i < rawRows.length; i++) {
      const rowNum = i + 2; // 1-indexed + header row
      const r = rawRows[i] ?? {};
      const nome = clampString(r.nome, 140);
      const guardianName = clampString(r.guardianName, 140);
      const guardianPhone = clampString(r.guardianPhone, 40);
      const guardianRelation = clampString(r.guardianRelation, 40) || "Mãe";
      const guardianEmail = clampString(r.guardianEmail, 160) || null;
      const dataNascimento = clampString(r.dataNascimento, 20) || null;
      const turmaRaw = clampString(r.turma, 100);
      const customMatricula = clampString(r.matricula, 40);

      if (!nome) {
        errors.push({ row: rowNum, nome: "(vazio)", reason: "Nome do aluno ausente." });
        continue;
      }
      if (!guardianName || !guardianPhone) {
        errors.push({
          row: rowNum,
          nome,
          reason: "Nome e telefone/WhatsApp do responsável são obrigatórios.",
        });
        continue;
      }
      if (school.limitPolicy === "block" && activeCount >= school.studentLimit) {
        errors.push({
          row: rowNum,
          nome,
          reason: `Limite do plano atingido (${activeCount}/${school.studentLimit}).`,
        });
        continue;
      }

      let matricula = customMatricula;
      if (matricula) {
        if (existingMatriculas.has(matricula)) {
          errors.push({
            row: rowNum,
            nome,
            reason: `Matrícula "${matricula}" já cadastrada.`,
          });
          continue;
        }
        existingMatriculas.add(matricula);
      } else {
        matricula = nextMatricula();
      }

      const classroomId = turmaRaw
        ? classroomMap.get(normalizeKey(turmaRaw)) ?? null
        : null;

      const created = await prisma.student.create({
        data: {
          schoolId,
          classroomId,
          matricula,
          nome,
          dataNascimento,
          status: "ativo",
          guardianName,
          guardianRelation,
          guardianPhone,
          guardianEmail,
          sameFinancialGuardian: true,
        },
        select: {
          id: true,
          nome: true,
          matricula: true,
          guardianName: true,
          guardianRelation: true,
          guardianEmail: true,
        },
      });

      activeCount += 1;
      importedCount += 1;

      if (createGuardianLogins) {
        const creds = await provisionUserAccount({
          schoolId,
          schoolSlug: school.slug,
          nome: created.guardianName,
          email: created.guardianEmail,
          fallbackPrefix: `resp.${created.matricula}`,
          role: "responsavel",
          cargo: `${created.guardianRelation} de ${created.nome}`,
          studentId: created.id,
          createdByUserId: access.user.id,
          ipAddress: ip,
        });
        generatedCredentials.push({
          studentName: created.nome,
          guardianName: created.guardianName,
          email: creds.email,
          temporaryPassword: creds.temporaryPassword,
          alreadyExisted: creds.alreadyExisted,
        });
      }
    }

    const activeStudentsCount = await syncSchoolActiveStudentsCount(schoolId);

    await recordAuditLog({
      schoolId,
      userId: access.user.id,
      action: "student.csv_import",
      resource: "student",
      details: {
        totalRows: rawRows.length,
        importedCount,
        skippedCount: errors.length,
      },
      ipAddress: ip,
    });

    return NextResponse.json(
      {
        importedCount,
        skippedCount: errors.length,
        errors,
        generatedCredentials,
        activeStudentsCount,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/schools/[id]/students/import error:", error);
    return NextResponse.json(
      { error: "Erro ao importar alunos via CSV." },
      { status: 500 }
    );
  }
}
