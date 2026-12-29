import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  AnnouncementRecord,
  AnnouncementResponseDto,
  AnnouncementType,
  AuthorizationDecision,
  ensureSeedAcademicData,
} from "@/lib/academic";
import {
  requireSchoolAccess,
  resolveRequestedGuardianStudentId,
} from "@/lib/auth";
import { clampString } from "@/lib/security";

function normalizeType(value: unknown): AnnouncementType {
  return value === "autorizacao" ? "autorizacao" : "comunicado";
}

function normalizeDecision(value: unknown): AuthorizationDecision | null {
  if (value === "autorizado" || value === "recusado") return value;
  return null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schoolId } = await context.params;
    const access = await requireSchoolAccess(request, schoolId, {
      requiredFeature: "comunicados",
      requiredPermission: "comunicados",
    });
    if ("error" in access) return access.error;

    await ensureSeedAcademicData(schoolId);

    const { searchParams } = new URL(request.url);
    // Enforce family-scoped studentId for responsavel (supports multiple children, prevents IDOR)
    const studentIdFilter =
      access.user.role === "responsavel"
        ? await resolveRequestedGuardianStudentId(
            schoolId,
            access.user,
            searchParams.get("studentId")
          )
        : searchParams.get("studentId")?.trim() || null;
    const tipoFilter = searchParams.get("tipo")?.trim() || null;

    const [activeStudents, announcements] = await Promise.all([
      prisma.student.findMany({
        where: { schoolId, status: "ativo" },
        select: {
          id: true,
          nome: true,
          classroomId: true,
          guardianName: true,
          classroom: { select: { nome: true } },
        },
      }),
      prisma.announcement.findMany({
        where: {
          schoolId,
          ...(tipoFilter === "comunicado" || tipoFilter === "autorizacao"
            ? { tipo: tipoFilter }
            : {}),
        },
        include: {
          responses: {
            include: {
              student: {
                select: {
                  nome: true,
                  guardianName: true,
                  classroom: { select: { nome: true } },
                },
              },
            },
            orderBy: { updatedAt: "desc" },
          },
        },
        orderBy: [{ urgente: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    const targetStudent = studentIdFilter
      ? activeStudents.find((s) => s.id === studentIdFilter) ?? null
      : null;

    const filteredAnnouncements = targetStudent
      ? announcements.filter(
          (a) =>
            a.targetClassroomId === null ||
            a.targetClassroomId === targetStudent.classroomId
        )
      : announcements;

    const result: AnnouncementRecord[] = filteredAnnouncements.map((a) => {
      const recipients = a.targetClassroomId
        ? activeStudents.filter((s) => s.classroomId === a.targetClassroomId)
        : activeStudents;
      const recipientIds = new Set(recipients.map((r) => r.id));
      // Only treat a.responses as a frozen publish snapshot if unread placeholder rows exist or cover all recipients
      const hasFrozenSnapshot =
        a.responses.length > 0 &&
        (a.responses.some((r) => r.readAt === null) ||
          a.responses.length >= recipients.length);

      const validResponses = hasFrozenSnapshot
        ? a.responses
        : a.responses.filter((r) => recipientIds.has(r.studentId));
      const readCount = validResponses.filter((r) => r.readAt !== null).length;
      const authorizedCount = validResponses.filter(
        (r) => r.authStatus === "autorizado"
      ).length;
      const declinedCount = validResponses.filter(
        (r) => r.authStatus === "recusado"
      ).length;
      const totalRecipients = hasFrozenSnapshot
        ? a.responses.length
        : recipients.length;
      const pendingAuthCount =
        a.tipo === "autorizacao"
          ? Math.max(0, totalRecipients - authorizedCount - declinedCount)
          : 0;

      const myResp = targetStudent
        ? a.responses.find((r) => r.studentId === targetStudent.id) ?? null
        : null;

      const responseDtos: AnnouncementResponseDto[] = validResponses.map((r) => ({
        id: r.id,
        studentId: r.studentId,
        studentName: r.student.nome,
        classroomName: r.student.classroom?.nome ?? null,
        guardianName: r.student.guardianName,
        readAt: r.readAt ? r.readAt.toISOString() : null,
        authStatus: normalizeDecision(r.authStatus),
        signedBy: r.signedBy,
        signedAt: r.signedAt ? r.signedAt.toISOString() : null,
        observacao: r.observacao,
      }));

      return {
        id: a.id,
        schoolId: a.schoolId,
        titulo: a.titulo,
        conteudo: a.conteudo,
        tipo: normalizeType(a.tipo),
        urgente: a.urgente,
        canal: a.canal,
        targetClassroomId: a.targetClassroomId,
        targetClassroomName: a.targetClassroomName ?? "Todas as turmas",
        eventDate: a.eventDate,
        createdBy: a.createdBy,
        createdAt: a.createdAt.toISOString(),
        totalRecipients,
        readCount,
        authorizedCount,
        declinedCount,
        pendingAuthCount,
        myResponse: myResp
          ? {
              readAt: myResp.readAt ? myResp.readAt.toISOString() : null,
              authStatus: normalizeDecision(myResp.authStatus),
              signedBy: myResp.signedBy,
              signedAt: myResp.signedAt ? myResp.signedAt.toISOString() : null,
              observacao: myResp.observacao,
            }
          : null,
        responses: studentIdFilter ? undefined : responseDtos,
      };
    });

    return NextResponse.json({ announcements: result });
  } catch (error) {
    console.error("GET /api/schools/[id]/announcements error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar comunicados e autorizações." },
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
      requiredFeature: "comunicados",
      requiredPermission: "comunicados",
    });
    if ("error" in access) return access.error;

    const body = await request.json();
    const titulo = clampString(body.titulo, 160);
    const conteudo = clampString(body.conteudo, 4000);

    if (!titulo || !conteudo) {
      return NextResponse.json(
        { error: "Título e mensagem são obrigatórios." },
        { status: 400 }
      );
    }

    const tipo = normalizeType(body.tipo);
    const urgente = Boolean(body.urgente);
    const canal =
      typeof body.canal === "string" && body.canal.trim()
        ? body.canal.trim()
        : "Portal";

    let targetClassroomId: string | null =
      typeof body.targetClassroomId === "string" &&
      body.targetClassroomId.trim() &&
      body.targetClassroomId !== "todas"
        ? body.targetClassroomId.trim()
        : null;
    let targetClassroomName = "Todas as turmas";

    if (targetClassroomId) {
      const classroom = await prisma.classroom.findFirst({
        where: { id: targetClassroomId, schoolId },
        select: { id: true, nome: true },
      });
      if (classroom) {
        targetClassroomName = classroom.nome;
      } else {
        targetClassroomId = null;
      }
    }

    const created = await prisma.announcement.create({
      data: {
        schoolId,
        titulo,
        conteudo,
        tipo,
        urgente,
        canal,
        targetClassroomId,
        targetClassroomName,
        eventDate:
          typeof body.eventDate === "string" && body.eventDate.trim()
            ? body.eventDate.trim()
            : null,
        createdBy: access.user.cargo
          ? `${access.user.nome} (${access.user.cargo})`
          : access.user.nome,
      },
    });

    // Freeze recipient snapshot at publish time so future enrollments do not alter denominators
    const targetStudents = await prisma.student.findMany({
      where: {
        schoolId,
        status: "ativo",
        ...(targetClassroomId ? { classroomId: targetClassroomId } : {}),
      },
      select: { id: true },
    });
    if (targetStudents.length > 0) {
      await prisma.announcementResponse.createMany({
        data: targetStudents.map((st) => ({
          announcementId: created.id,
          studentId: st.id,
          readAt: null,
        })),
      });
    }

    return NextResponse.json({ announcement: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/schools/[id]/announcements error:", error);
    return NextResponse.json(
      { error: "Erro ao publicar comunicado." },
      { status: 500 }
    );
  }
}
