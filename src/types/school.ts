export type UserRole = "direcao" | "professor" | "responsavel";

export interface RoleMeta {
  id: UserRole;
  label: string;
  shortLabel: string;
  userName: string;
  userTitle: string;
  avatarInitials: string;
  accentColor: string;
  description: string;
}

export type ModuleId =
  | "dashboard"
  | "alunos"
  | "professores"
  | "financeiro"
  | "whatsapp"
  | "comunicados"
  | "calendario"
  | "relatorios"
  | "chamada"
  | "notas"
  | "ocorrencias"
  | "boletim"
  | "autorizacoes"
  | "usuarios"
  | "planos";

export interface NavItem {
  id: ModuleId;
  label: string;
  icon: string;
  badge?: string;
  status: "pronto" | "em_breve";
  description: string;
}

export interface KpiMetric {
  id: string;
  label: string;
  value: string;
  subtitle: string;
  trend: string;
  trendType: "positive" | "negative" | "neutral";
  accent: "indigo" | "emerald" | "amber" | "rose";
}

export interface MonthlyRevenue {
  month: string;
  recebido: number;
  pendente: number;
  inadimplenciaPct: number;
}

export interface DelinquencyRecord {
  id: string;
  responsavel: string;
  aluno: string;
  turma: string;
  valor: number;
  vencimento: string;
  diasAtraso: number;
  statusRegua: "Lembrete D+1 enviado" | "Pix copiado" | "Aguardando disparo" | "Acordo em aberto";
  telefone: string;
}

export interface Announcement {
  id: string;
  titulo: string;
  publico: string;
  data: string;
  lidos: number;
  totalDestinatarios: number;
  canal: "App + WhatsApp" | "Portal";
  urgente?: boolean;
}

export interface CalendarEvent {
  id: string;
  titulo: string;
  data: string;
  diaMes: string;
  mesAbrev: string;
  tipo: "pedagogico" | "financeiro" | "evento" | "reuniao";
  detalhe: string;
}

export interface TurmaResumo {
  id: string;
  nome: string;
  turno: "Manhã" | "Tarde";
  alunos: number;
  capacidade: number;
  frequenciaHoje: number;
  professorRegente: string;
}

export interface PendingAction {
  id: string;
  titulo: string;
  detalhe: string;
  categoria: "financeiro" | "pedagogico" | "secretaria" | "comunicacao";
  ctaLabel: string;
  targetModule: ModuleId;
}
