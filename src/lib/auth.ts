import crypto from "crypto";
import { NextResponse } from "next/server";
import type { School } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { FeatureKey, parseEnabledModules } from "@/lib/modules";
import { ensureSeedSchools } from "@/lib/seedSchools";
import {
  ALL_STAFF_PERMISSIONS,
  parseStaffPermissions,
  StaffPermission,
} from "@/lib/permissions";
import { getClientIp, recordAuditLog } from "@/lib/security";

export const SESSION_COOKIE_NAME = "ge_session";
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export type AuthRole = "admin" | "direcao" | "professor" | "responsavel";

export interface AuthUser {
  id: string;
  email: string;
  nome: string;
  cargo: string | null;
  role: AuthRole;
  isSchoolAdmin: boolean;
  mustChangePassword: boolean;
  permissions: StaffPermission[];
  schoolId: string | null;
  studentId: string | null;
}

export function normalizeAuthRole(value: string): AuthRole {
  if (
    value === "admin" ||
    value === "direcao" ||
    value === "professor" ||
    value === "responsavel"
  ) {
    return value;
  }
  return "responsavel";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexHash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateTemporaryPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const pick = (chars: string) => chars[crypto.randomInt(0, chars.length)];
  const raw = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(lower),
    "@",
    pick(digits),
    pick(digits),
    pick(digits),
    pick(upper),
  ];
  return raw.join("");
}

function slugifyEmailPart(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 32);
}

export interface ProvisionedCredentials {
  created: boolean;
  alreadyExisted: boolean;
  email: string;
  temporaryPassword?: string;
  mustChangePassword: boolean;
}

export async function provisionUserAccount(params: {
  schoolId: string;
  schoolSlug: string;
  nome: string;
  email: string | null | undefined;
  fallbackPrefix: string;
  role: "professor" | "responsavel";
  cargo: string;
  studentId?: string | null;
  createdByUserId?: string | null;
  ipAddress?: string | null;
}): Promise<ProvisionedCredentials> {
  const cleanedEmail =
    typeof params.email === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.email.trim())
      ? params.email.trim().toLowerCase()
      : null;

  let targetEmail = cleanedEmail;
  if (!targetEmail) {
    const domain = `${slugifyEmailPart(params.schoolSlug) || "escola"}.escola.br`;
    const base = slugifyEmailPart(params.fallbackPrefix) || "usuario";
    let candidate = `${base}@${domain}`;
    let suffix = 2;
    while (
      await prisma.user.findUnique({
        where: { email: candidate },
        select: { id: true },
      })
    ) {
      candidate = `${base}.${suffix}@${domain}`;
      suffix += 1;
    }
    targetEmail = candidate;
  } else {
    const existing = await prisma.user.findUnique({
      where: { email: targetEmail },
      select: { id: true, schoolId: true },
    });
    if (existing) {
      return {
        created: false,
        alreadyExisted: true,
        email: targetEmail,
        mustChangePassword: false,
      };
    }
  }

  const temporaryPassword = generateTemporaryPassword();

  const created = await prisma.user.create({
    data: {
      email: targetEmail,
      nome: params.nome.slice(0, 140),
      cargo: params.cargo.slice(0, 100),
      passwordHash: hashPassword(temporaryPassword),
      mustChangePassword: true,
      role: params.role,
      isSchoolAdmin: false,
      permissions: "[]",
      schoolId: params.schoolId,
      studentId: params.role === "responsavel" ? params.studentId ?? null : null,
      ativo: true,
    },
    select: { id: true },
  });

  await recordAuditLog({
    schoolId: params.schoolId,
    userId: params.createdByUserId ?? null,
    action: "user.auto_provision",
    resource: "user",
    resourceId: created.id,
    details: { email: targetEmail, role: params.role },
    ipAddress: params.ipAddress ?? null,
  });

  return {
    created: true,
    alreadyExisted: false,
    email: targetEmail,
    temporaryPassword,
    mustChangePassword: true,
  };
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function parseCookieHeader(
  cookieHeader: string | null,
  name: string
): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function createSession(userId: string, request?: Request) {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
      ipAddress: request ? getClientIp(request) : null,
      userAgent: request?.headers.get("user-agent")?.slice(0, 250) ?? null,
    },
  });

  return { token: rawToken, expiresAt };
}

export async function deleteSessionByToken(rawToken: string) {
  const tokenHash = hashSessionToken(rawToken);
  await prisma.session.deleteMany({ where: { tokenHash } });
}

export function setSessionCookie(
  response: NextResponse,
  token: string,
  expiresAt: Date
) {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

async function getSessionWithSchool(
  request: Request
): Promise<{ user: AuthUser; userSchool: School | null } | null> {
  const rawToken = parseCookieHeader(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME
  );
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          nome: true,
          cargo: true,
          role: true,
          isSchoolAdmin: true,
          mustChangePassword: true,
          permissions: true,
          schoolId: true,
          studentId: true,
          ativo: true,
          school: true,
        },
      },
    },
  });

  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now() || !session.user.ativo) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  const role = normalizeAuthRole(session.user.role);
  const isSchoolAdmin = role === "admin" || (role === "direcao" && session.user.isSchoolAdmin);
  const permissions = isSchoolAdmin
    ? [...ALL_STAFF_PERMISSIONS]
    : parseStaffPermissions(session.user.permissions);

  return {
    user: {
      id: session.user.id,
      email: session.user.email,
      nome: session.user.nome,
      cargo: session.user.cargo ?? null,
      role,
      isSchoolAdmin,
      mustChangePassword: Boolean(session.user.mustChangePassword),
      permissions,
      schoolId: session.user.schoolId,
      studentId: session.user.studentId,
    },
    userSchool: session.user.school,
  };
}

export async function getSessionFromRequest(
  request: Request
): Promise<AuthUser | null> {
  const result = await getSessionWithSchool(request);
  return result?.user ?? null;
}

export async function requireAuth(
  request: Request
): Promise<{ user: AuthUser } | { error: NextResponse }> {
  const user = await getSessionFromRequest(request);
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Autenticação obrigatória. Faça login para continuar." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireAdmin(
  request: Request
): Promise<{ user: AuthUser } | { error: NextResponse }> {
  const auth = await requireAuth(request);
  if ("error" in auth) return auth;
  if (auth.user.role !== "admin") {
    return {
      error: NextResponse.json(
        { error: "Acesso restrito ao Operador Técnico (/admin)." },
        { status: 403 }
      ),
    };
  }
  return auth;
}

export async function requireSchoolAccess(
  request: Request,
  schoolId: string,
  options?: {
    roles?: AuthRole[];
    requiredFeature?: FeatureKey;
    requireSchoolAdmin?: boolean;
    requiredPermission?: StaffPermission | StaffPermission[];
  }
): Promise<
  | { user: AuthUser; school: School; enabledModules: FeatureKey[] }
  | { error: NextResponse }
> {
  const sessionResult = await getSessionWithSchool(request);
  if (!sessionResult) {
    return {
      error: NextResponse.json(
        { error: "Autenticação obrigatória. Faça login para continuar." },
        { status: 401 }
      ),
    };
  }

  const { user, userSchool } = sessionResult;

  // Strict multi-tenant isolation (check before hitting DB for other schools)
  if (user.role !== "admin" && user.schoolId !== schoolId) {
    return {
      error: NextResponse.json(
        { error: "Acesso negado a dados de outra escola." },
        { status: 403 }
      ),
    };
  }

  const school =
    userSchool && userSchool.id === schoolId
      ? userSchool
      : await prisma.school.findUnique({ where: { id: schoolId } });
  if (!school) {
    return {
      error: NextResponse.json(
        { error: "Escola não encontrada." },
        { status: 404 }
      ),
    };
  }

  // Role-based access control
  if (options?.roles && !options.roles.includes(user.role)) {
    return {
      error: NextResponse.json(
        { error: "Seu perfil não tem permissão para esta operação." },
        { status: 403 }
      ),
    };
  }

  // School Superuser (Direção Geral) enforcement
  if (options?.requireSchoolAdmin) {
    const allowedSuper =
      user.role === "admin" || (user.role === "direcao" && user.isSchoolAdmin);
    if (!allowedSuper) {
      return {
        error: NextResponse.json(
          {
            error:
              "Ação restrita ao Superusuário da Direção. Solicite acesso à Direção Geral.",
          },
          { status: 403 }
        ),
      };
    }
  }

  // Granular permission check for limited Direção collaborators
  if (
    options?.requiredPermission &&
    user.role === "direcao" &&
    !user.isSchoolAdmin
  ) {
    const requiredList = Array.isArray(options.requiredPermission)
      ? options.requiredPermission
      : [options.requiredPermission];
    const hasAny = requiredList.some((p) => user.permissions.includes(p));
    if (!hasAny) {
      return {
        error: NextResponse.json(
          {
            error:
              "Seu usuário tem autonomia limitada e não possui permissão para este módulo.",
          },
          { status: 403 }
        ),
      };
    }
  }

  const enabledModules = parseEnabledModules(school.enabledModules);

  // Enforce role-level module gating for school users
  if (user.role === "professor" && !enabledModules.includes("professores")) {
    return {
      error: NextResponse.json(
        { error: "O módulo Portal do Professor não está ativo neste plano." },
        { status: 403 }
      ),
    };
  }
  if (
    user.role === "responsavel" &&
    !enabledModules.includes("portal_responsavel")
  ) {
    return {
      error: NextResponse.json(
        { error: "O Portal do Responsável não está ativo neste plano." },
        { status: 403 }
      ),
    };
  }

  // Enforce feature-level module gating
  if (
    options?.requiredFeature &&
    user.role !== "admin" &&
    !enabledModules.includes(options.requiredFeature)
  ) {
    return {
      error: NextResponse.json(
        {
          error: `O módulo "${options.requiredFeature}" não está habilitado no plano desta escola.`,
        },
        { status: 403 }
      ),
    };
  }

  return { user, school, enabledModules };
}

/**
 * Resolves ALL student IDs belonging to an authenticated guardian (supports multi-child families)
 * while enforcing strict multi-tenant & anti-IDOR isolation.
 */
export async function resolveGuardianStudentIds(
  schoolId: string,
  user: Pick<AuthUser, "email" | "studentId">
): Promise<string[]> {
  const schoolStudents = await prisma.student.findMany({
    where: { schoolId },
    select: {
      id: true,
      guardianEmail: true,
      guardianPhone: true,
      guardianName: true,
    },
  });

  const normalizedEmail = user.email.trim().toLowerCase();
  const primary = user.studentId
    ? schoolStudents.find((s) => s.id === user.studentId) ?? null
    : null;
  const primaryPhoneDigits = primary
    ? primary.guardianPhone.replace(/\D/g, "")
    : "";

  const matchedIds = new Set<string>();
  if (primary) matchedIds.add(primary.id);

  for (const s of schoolStudents) {
    const emailMatch =
      s.guardianEmail &&
      s.guardianEmail.trim().toLowerCase() === normalizedEmail;
    const phoneDigits = s.guardianPhone.replace(/\D/g, "");
    const phoneMatch =
      primary &&
      primaryPhoneDigits.length >= 8 &&
      phoneDigits === primaryPhoneDigits;

    if (emailMatch || phoneMatch) {
      matchedIds.add(s.id);
    }
  }

  return Array.from(matchedIds);
}

/**
 * Validates a requested studentId for a guardian against their allowed children list.
 * Falls back to their first child or "__none__" so they can never access another family's data.
 */
export async function resolveRequestedGuardianStudentId(
  schoolId: string,
  user: Pick<AuthUser, "email" | "studentId">,
  requestedId: string | null | undefined
): Promise<string> {
  const allowedIds = await resolveGuardianStudentIds(schoolId, user);
  if (allowedIds.length === 0) return "__none__";
  const cleaned = requestedId?.trim();
  if (cleaned && allowedIds.includes(cleaned)) {
    return cleaned;
  }
  return allowedIds[0];
}

/**
 * Resolves all Classroom IDs allocated to a professor (as regent or subject teacher).
 */
export async function resolveTeacherClassroomIds(
  schoolId: string,
  user: Pick<AuthUser, "email" | "nome">
): Promise<string[]> {
  const [teachers, classrooms] = await Promise.all([
    prisma.teacher.findMany({
      where: { schoolId },
      select: { nome: true, email: true },
    }),
    prisma.classroom.findMany({
      where: { schoolId },
      select: {
        id: true,
        regentTeacherName: true,
        subjectAssignments: true,
      },
    }),
  ]);

  const userEmail = user.email.trim().toLowerCase();
  const userName = user.nome.trim().toLowerCase();
  const matchedTeacher = teachers.find(
    (t) =>
      (t.email && t.email.trim().toLowerCase() === userEmail) ||
      t.nome.trim().toLowerCase() === userName
  );
  const candidateNames = new Set<string>([userName]);
  if (matchedTeacher?.nome) {
    candidateNames.add(matchedTeacher.nome.trim().toLowerCase());
  }

  const allowedIds: string[] = [];
  for (const room of classrooms) {
    const regent = (room.regentTeacherName ?? "").trim().toLowerCase();
    if (regent && candidateNames.has(regent)) {
      allowedIds.push(room.id);
      continue;
    }
    try {
      const parsed = JSON.parse(room.subjectAssignments || "[]");
      if (
        Array.isArray(parsed) &&
        parsed.some(
          (item: { professor?: unknown }) =>
            typeof item?.professor === "string" &&
            candidateNames.has(item.professor.trim().toLowerCase())
        )
      ) {
        allowedIds.push(room.id);
      }
    } catch {
      // ignore malformed JSON
    }
  }
  return allowedIds;
}

const globalForUserSeed = globalThis as unknown as {
  __geSeededUsersPromise?: Promise<void> | null;
};

export async function ensureSeedUsers(): Promise<void> {
  if (!globalForUserSeed.__geSeededUsersPromise) {
    globalForUserSeed.__geSeededUsersPromise = (async () => {
      await ensureSeedSchools();

      const existingUsersCount = await prisma.user.count();
      if (existingUsersCount > 0 && process.env.ENABLE_DEMO_SEED !== "true") {
        return;
      }

      const schools = await prisma.school.findMany({
        orderBy: { createdAt: "asc" },
      });

      const horizonte =
        schools.find((s) => s.slug === "colegio-horizonte") ?? schools[0];
      const vidaNova = schools.find((s) => s.slug === "escola-vida-nova");
      const saber = schools.find((s) => s.slug === "instituto-saber");

      const firstHorizonteStudent = horizonte
        ? await prisma.student.findFirst({
            where: { schoolId: horizonte.id, status: "ativo" },
            orderBy: { nome: "asc" },
            select: { id: true, guardianName: true },
          })
        : null;

      const seedAccounts: Array<{
        email: string;
        nome: string;
        cargo: string;
        password: string;
        role: AuthRole;
        isSchoolAdmin: boolean;
        permissions: StaffPermission[];
        schoolId: string | null;
        studentId: string | null;
      }> = [
        {
          email: "admin@gerenciadorescolar.com.br",
          nome: "Operador Técnico",
          cargo: "Administrador da Plataforma",
          password: process.env.SEED_ADMIN_PASSWORD || "Admin@2026",
          role: "admin",
          isSchoolAdmin: true,
          permissions: [...ALL_STAFF_PERMISSIONS],
          schoolId: null,
          studentId: null,
        },
      ];

      if (horizonte) {
        seedAccounts.push(
          {
            email: "direcao@colegiohorizonte.com.br",
            nome: "Ana Paula Mendes",
            cargo: "Diretora Geral (Superusuário)",
            password: process.env.SEED_DIRECAO_PASSWORD || "Direcao@2026",
            role: "direcao",
            isSchoolAdmin: true,
            permissions: [...ALL_STAFF_PERMISSIONS],
            schoolId: horizonte.id,
            studentId: null,
          },
          {
            email: "secretaria@colegiohorizonte.com.br",
            nome: "Juliana Costa",
            cargo: "Secretaria Escolar (Autonomia Limitada)",
            password: process.env.SEED_SECRETARIA_PASSWORD || "Secretaria@2026",
            role: "direcao",
            isSchoolAdmin: false,
            permissions: ["dashboard", "alunos", "comunicados", "calendario"],
            schoolId: horizonte.id,
            studentId: null,
          },
          {
            email: "professor@colegiohorizonte.com.br",
            nome: "Prof. Carlos Eduardo",
            cargo: "Professor Titular",
            password: process.env.SEED_PROFESSOR_PASSWORD || "Prof@2026",
            role: "professor",
            isSchoolAdmin: false,
            permissions: [],
            schoolId: horizonte.id,
            studentId: null,
          },
          {
            email: "responsavel@colegiohorizonte.com.br",
            nome: firstHorizonteStudent?.guardianName ?? "Mariana Souza",
            cargo: "Responsável Legal",
            password: process.env.SEED_RESPONSAVEL_PASSWORD || "Familia@2026",
            role: "responsavel",
            isSchoolAdmin: false,
            permissions: [],
            schoolId: horizonte.id,
            studentId: firstHorizonteStudent?.id ?? null,
          }
        );
      }

      if (vidaNova) {
        seedAccounts.push({
          email: "direcao@escolavidanova.com.br",
          nome: "Direção Vida Nova",
          cargo: "Direção Geral (Superusuário)",
          password: process.env.SEED_DIRECAO_PASSWORD || "Direcao@2026",
          role: "direcao",
          isSchoolAdmin: true,
          permissions: [...ALL_STAFF_PERMISSIONS],
          schoolId: vidaNova.id,
          studentId: null,
        });
      }

      if (saber) {
        seedAccounts.push({
          email: "direcao@institutosaber.com.br",
          nome: "Direção Instituto Saber",
          cargo: "Direção Geral (Superusuário)",
          password: process.env.SEED_DIRECAO_PASSWORD || "Direcao@2026",
          role: "direcao",
          isSchoolAdmin: true,
          permissions: [...ALL_STAFF_PERMISSIONS],
          schoolId: saber.id,
          studentId: null,
        });
      }

      for (const acc of seedAccounts) {
        await prisma.user.upsert({
          where: { email: acc.email },
          update: acc.isSchoolAdmin
            ? {
                isSchoolAdmin: true,
                cargo: acc.cargo,
                permissions: JSON.stringify(acc.permissions),
              }
            : {},
          create: {
            email: acc.email,
            nome: acc.nome,
            cargo: acc.cargo,
            passwordHash: hashPassword(acc.password),
            role: acc.role,
            isSchoolAdmin: acc.isSchoolAdmin,
            permissions: JSON.stringify(acc.permissions),
            schoolId: acc.schoolId,
            studentId: acc.studentId,
            ativo: true,
          },
        });
      }
    })().catch((err) => {
      globalForUserSeed.__geSeededUsersPromise = null;
      throw err;
    });
  }
  return globalForUserSeed.__geSeededUsersPromise;
}
