import { ModuleId, UserRole } from "@/types/school";

export type FeatureKey =
  | "academico"
  | "professores"
  | "financeiro"
  | "whatsapp"
  | "comunicados"
  | "calendario"
  | "relatorios"
  | "portal_responsavel";

export interface FeatureDefinition {
  key: FeatureKey;
  label: string;
  description: string;
  category: "Base" | "Pedagógico" | "Financeiro" | "Comunicação";
  required?: boolean;
  dependsOn?: FeatureKey[];
}

export interface PlanPreset {
  id: string;
  name: string;
  tagline: string;
  suggestedPrice: string;
  modules: FeatureKey[];
}

export type LimitPolicy = "alert" | "block";

export interface StudentTier {
  id: string;
  label: string;
  limit: number;
  recommended?: boolean;
  suggestedWhatsapp: number;
  description: string;
}

export interface SchoolRecord {
  id: string;
  slug: string;
  nome: string;
  cidade: string;
  anoLetivo: string;
  bimestreAtual: string;
  planPreset: string;
  enabledModules: FeatureKey[];
  studentLimit: number;
  activeStudentsCount: number;
  limitPolicy: LimitPolicy;
  whatsappQuota: number;
  customDomain: string | null;
  logoUrl: string | null;
  primaryColor: string;
  createdAt?: string;
  updatedAt?: string;
}

export const STUDENT_TIERS: StudentTier[] = [
  {
    id: "100",
    label: "Até 100 alunos",
    limit: 100,
    suggestedWhatsapp: 350,
    description: "Escolas infantis e pequeno porte",
  },
  {
    id: "300",
    label: "Até 300 alunos",
    limit: 300,
    recommended: true,
    suggestedWhatsapp: 1000,
    description: "Faixa mais comum (Infantil + Fund. I)",
  },
  {
    id: "500",
    label: "Até 500 alunos",
    limit: 500,
    suggestedWhatsapp: 1500,
    description: "Porte médio (Infantil + Fundamental completo)",
  },
];

export const FEATURE_CATALOG: FeatureDefinition[] = [
  {
    key: "academico",
    label: "Alunos, Turmas & Secretaria",
    description: "Cadastro de alunos, responsáveis, turmas, turnos e rematrículas.",
    category: "Base",
    required: true,
  },
  {
    key: "professores",
    label: "Portal do Professor",
    description: "Acesso docente com chamada diária, notas por bimestre e ocorrências.",
    category: "Pedagógico",
  },
  {
    key: "financeiro",
    label: "Financeiro & Pix/Boleto",
    description: "Mensalidades, emissão de Pix/boleto, fluxo de caixa e inadimplência.",
    category: "Financeiro",
  },
  {
    key: "whatsapp",
    label: "Avisos WhatsApp Oficial (Meta)",
    description: "Lembretes automáticos de vencimento, 2ª via Pix e avisos urgentes.",
    category: "Comunicação",
  },
  {
    key: "comunicados",
    label: "Comunicados com Leitura",
    description: "Envio segmentado por turma com confirmação de leitura pelas famílias.",
    category: "Comunicação",
  },
  {
    key: "calendario",
    label: "Calendário Escolar",
    description: "Datas de provas, reuniões de pais, passeios e fechamento de bimestre.",
    category: "Pedagógico",
  },
  {
    key: "relatorios",
    label: "Relatórios & Documentos PDF",
    description: "Boletins, históricos, declarações automáticas e exportação gerencial.",
    category: "Base",
  },
  {
    key: "portal_responsavel",
    label: "Portal do Aluno / Responsável",
    description: "Acesso da família para ver notas, faltas, comunicados, Pix e autorizações.",
    category: "Comunicação",
  },
];

export const PLAN_PRESETS: PlanPreset[] = [
  {
    id: "completo",
    name: "Sistema Completo",
    tagline: "Gestão acadêmica + Financeiro Pix + WhatsApp + Portais",
    suggestedPrice: "R$ 2,50 / aluno",
    modules: [
      "academico",
      "professores",
      "financeiro",
      "whatsapp",
      "comunicados",
      "calendario",
      "relatorios",
      "portal_responsavel",
    ],
  },
  {
    id: "pedagogico",
    name: "Pedagógico (Sem Financeiro)",
    tagline: "Foco em secretaria, professores, notas, chamada e comunicação",
    suggestedPrice: "R$ 1,80 / aluno",
    modules: [
      "academico",
      "professores",
      "comunicados",
      "calendario",
      "relatorios",
      "portal_responsavel",
    ],
  },
  {
    id: "alunos_professores",
    name: "Somente Alunos & Professores",
    tagline: "Operação enxuta de secretaria, turmas, chamada e lançamento de notas",
    suggestedPrice: "R$ 1,20 / aluno",
    modules: ["academico", "professores"],
  },
  {
    id: "financeiro_comunicacao",
    name: "Financeiro + Comunicação",
    tagline: "Ideal para escolas que já têm diário e querem resolver inadimplência e recados",
    suggestedPrice: "R$ 1,90 / aluno",
    modules: [
      "academico",
      "financeiro",
      "whatsapp",
      "comunicados",
      "portal_responsavel",
    ],
  },
];

export const ALL_FEATURE_KEYS: FeatureKey[] = FEATURE_CATALOG.map((f) => f.key);

export function parseEnabledModules(raw: string): FeatureKey[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((item): item is FeatureKey =>
        ALL_FEATURE_KEYS.includes(item as FeatureKey)
      );
      if (!valid.includes("academico")) {
        valid.unshift("academico");
      }
      return Array.from(new Set(valid));
    }
  } catch {
    // fallback below
  }
  return ["academico"];
}

export function isRoleEnabled(role: UserRole, enabledModules: FeatureKey[]): boolean {
  if (role === "direcao") return true;
  if (role === "professor") return enabledModules.includes("professores");
  if (role === "responsavel") return enabledModules.includes("portal_responsavel");
  return false;
}

export function isNavModuleEnabled(
  moduleId: ModuleId,
  enabledModules: FeatureKey[]
): boolean {
  switch (moduleId) {
    case "dashboard":
      return true;
    case "alunos":
      return enabledModules.includes("academico");
    case "professores":
    case "chamada":
    case "notas":
    case "ocorrencias":
      return enabledModules.includes("professores");
    case "financeiro":
      return enabledModules.includes("financeiro");
    case "whatsapp":
      return enabledModules.includes("whatsapp");
    case "comunicados":
      return enabledModules.includes("comunicados");
    case "calendario":
      return enabledModules.includes("calendario");
    case "relatorios":
      return enabledModules.includes("relatorios");
    case "boletim":
      return enabledModules.includes("professores") || enabledModules.includes("academico");
    case "autorizacoes":
      return enabledModules.includes("comunicados") || enabledModules.includes("portal_responsavel");
    default:
      return true;
  }
}

export function detectPlanPreset(enabledModules: FeatureKey[]): string {
  const sorted = [...enabledModules].sort().join(",");
  for (const preset of PLAN_PRESETS) {
    if ([...preset.modules].sort().join(",") === sorted) {
      return preset.id;
    }
  }
  return "personalizado";
}

export function getSuggestedMonthlyRange(
  enabledModules: FeatureKey[],
  studentLimit: number
): { min: number; max: number; perStudentLabel: string } {
  const count = enabledModules.length;
  const hasFinance = enabledModules.includes("financeiro");
  const hasWhatsapp = enabledModules.includes("whatsapp");

  let minPerStudent = 1.1;
  let maxPerStudent = 1.5;

  if (count >= 7 || (hasFinance && hasWhatsapp)) {
    minPerStudent = 1.8;
    maxPerStudent = 2.5;
  } else if (count >= 5 || hasFinance) {
    minPerStudent = 1.5;
    maxPerStudent = 2.1;
  }

  const min = Math.max(150, Math.round(studentLimit * minPerStudent));
  const max = Math.max(250, Math.round(studentLimit * maxPerStudent));

  return {
    min,
    max,
    perStudentLabel: `R$ ${minPerStudent.toFixed(2).replace(".", ",")}–${maxPerStudent
      .toFixed(2)
      .replace(".", ",")}/aluno`,
  };
}
