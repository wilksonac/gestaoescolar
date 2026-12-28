export type StaffPermission =
  | "dashboard"
  | "alunos"
  | "professores"
  | "financeiro"
  | "whatsapp"
  | "comunicados"
  | "calendario"
  | "relatorios";

export interface StaffPermissionMeta {
  key: StaffPermission;
  label: string;
  description: string;
}

export const STAFF_PERMISSION_CATALOG: StaffPermissionMeta[] = [
  {
    key: "dashboard",
    label: "Visão Geral",
    description: "Acesso ao painel de indicadores da escola",
  },
  {
    key: "alunos",
    label: "Alunos & Turmas",
    description: "Matrículas, turmas, transferências e cadastro de famílias",
  },
  {
    key: "professores",
    label: "Professores",
    description: "Cadastro docente, carga horária e atribuição de turmas",
  },
  {
    key: "financeiro",
    label: "Financeiro & Pix",
    description: "Mensalidades, emissão de cobranças, baixas e descontos",
  },
  {
    key: "whatsapp",
    label: "Avisos WhatsApp",
    description: "Disparo de lembretes automáticos e edição de templates",
  },
  {
    key: "comunicados",
    label: "Comunicados",
    description: "Envio de avisos e autorizações digitais às famílias",
  },
  {
    key: "calendario",
    label: "Calendário Escolar",
    description: "Criação e gestão de eventos, provas e reuniões",
  },
  {
    key: "relatorios",
    label: "Relatórios & Boletins",
    description: "Acompanhamento pedagógico e exportação de boletins",
  },
];

export const ALL_STAFF_PERMISSIONS: StaffPermission[] =
  STAFF_PERMISSION_CATALOG.map((p) => p.key);

export interface StaffPreset {
  id: string;
  label: string;
  cargo: string;
  permissions: StaffPermission[];
}

export const STAFF_PERMISSION_PRESETS: StaffPreset[] = [
  {
    id: "secretaria",
    label: "Secretaria Escolar",
    cargo: "Secretaria Escolar",
    permissions: ["dashboard", "alunos", "comunicados", "calendario"],
  },
  {
    id: "financeiro",
    label: "Analista Financeiro",
    cargo: "Analista Financeiro",
    permissions: ["dashboard", "financeiro", "whatsapp"],
  },
  {
    id: "coordenacao",
    label: "Coordenação Pedagógica",
    cargo: "Coordenação Pedagógica",
    permissions: [
      "dashboard",
      "alunos",
      "professores",
      "comunicados",
      "calendario",
      "relatorios",
    ],
  },
];

export function parseStaffPermissions(raw: unknown): StaffPermission[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  const valid = list.filter((item): item is StaffPermission =>
    ALL_STAFF_PERMISSIONS.includes(item as StaffPermission)
  );
  return Array.from(new Set(valid));
}
