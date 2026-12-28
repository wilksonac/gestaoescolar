import { prisma } from "@/lib/prisma";
import { ensureSeedAcademicData } from "@/lib/academic";
import { LimitPolicy, parseEnabledModules, SchoolRecord } from "@/lib/modules";

const DEFAULT_SCHOOLS = [
  {
    slug: "colegio-horizonte",
    nome: "Colégio Horizonte",
    cidade: "Unidade Centro • Infantil e Fundamental",
    anoLetivo: "2026",
    bimestreAtual: "2º Bimestre",
    planPreset: "completo",
    enabledModules: JSON.stringify([
      "academico",
      "professores",
      "financeiro",
      "whatsapp",
      "comunicados",
      "calendario",
      "relatorios",
      "portal_responsavel",
    ]),
    studentLimit: 300,
    activeStudentsCount: 284,
    limitPolicy: "alert",
    whatsappQuota: 1000,
    customDomain: "portal.colegiohorizonte.com.br",
    logoUrl: null,
    primaryColor: "#4f46e5",
  },
  {
    slug: "escola-vida-nova",
    nome: "Escola Vida Nova",
    cidade: "Bairro Jardim • Sem Módulo Financeiro",
    anoLetivo: "2026",
    bimestreAtual: "2º Bimestre",
    planPreset: "pedagogico",
    enabledModules: JSON.stringify([
      "academico",
      "professores",
      "comunicados",
      "calendario",
      "relatorios",
      "portal_responsavel",
    ]),
    studentLimit: 300,
    activeStudentsCount: 142,
    limitPolicy: "alert",
    whatsappQuota: 0,
    customDomain: "portal.escolavidanova.com.br",
    logoUrl: null,
    primaryColor: "#059669",
  },
  {
    slug: "instituto-saber",
    nome: "Instituto Saber",
    cidade: "Unidade Sul • Somente Alunos e Professores",
    anoLetivo: "2026",
    bimestreAtual: "2º Bimestre",
    planPreset: "alunos_professores",
    enabledModules: JSON.stringify(["academico", "professores"]),
    studentLimit: 100,
    activeStudentsCount: 94,
    limitPolicy: "block",
    whatsappQuota: 0,
    customDomain: null,
    logoUrl: null,
    primaryColor: "#0284c7",
  },
];

export function serializeSchool(row: {
  id: string;
  slug: string;
  nome: string;
  cidade: string;
  anoLetivo: string;
  bimestreAtual: string;
  planPreset: string;
  enabledModules: string;
  studentLimit: number;
  activeStudentsCount: number;
  limitPolicy: string;
  whatsappQuota: number;
  customDomain?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  createdAt: Date;
  updatedAt: Date;
}): SchoolRecord {
  const limitPolicy: LimitPolicy =
    row.limitPolicy === "block" ? "block" : "alert";

  return {
    id: row.id,
    slug: row.slug,
    nome: row.nome,
    cidade: row.cidade,
    anoLetivo: row.anoLetivo,
    bimestreAtual: row.bimestreAtual,
    planPreset: row.planPreset,
    enabledModules: parseEnabledModules(row.enabledModules),
    studentLimit: row.studentLimit,
    activeStudentsCount: row.activeStudentsCount,
    limitPolicy,
    whatsappQuota: row.whatsappQuota,
    customDomain: row.customDomain ?? null,
    logoUrl: row.logoUrl ?? null,
    primaryColor: row.primaryColor || "#4f46e5",
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const globalForSchoolSeed = globalThis as unknown as {
  __geSchoolsSeededPromise?: Promise<void> | null;
};

export async function ensureSeedSchools() {
  if (!globalForSchoolSeed.__geSchoolsSeededPromise) {
    globalForSchoolSeed.__geSchoolsSeededPromise = (async () => {
      const count = await prisma.school.count();
      if (count === 0 && process.env.ENABLE_DEMO_SEED === "true") {
        for (const school of DEFAULT_SCHOOLS) {
          await prisma.school.upsert({
            where: { slug: school.slug },
            update: {},
            create: school,
          });
        }
        const allSchools = await prisma.school.findMany({
          select: { id: true },
        });
        await Promise.all(allSchools.map((s) => ensureSeedAcademicData(s.id)));
      }
    })().catch((err) => {
      globalForSchoolSeed.__geSchoolsSeededPromise = null;
      throw err;
    });
  }
  return globalForSchoolSeed.__geSchoolsSeededPromise;
}
