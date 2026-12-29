import { prisma } from "@/lib/prisma";

export type EducationStage = "infantil" | "fund1" | "fund2" | "medio";
export type TeachingModel = "polivalente" | "disciplinas";
export type StudentStatus = "ativo" | "inativo" | "transferido";
export type TeacherType = "polivalente" | "disciplinas" | "ambos";
export type TeacherStatus = "ativo" | "afastado" | "inativo";
export type AttendanceStatus = "presente" | "falta" | "justificada";
export type InvoiceStatus = "pago" | "pendente" | "atrasado" | "cancelado";
export type PaymentMethod = "pix" | "boleto" | "cartao" | "dinheiro" | "transferencia";
export type AnnouncementType = "comunicado" | "autorizacao";
export type AuthorizationDecision = "autorizado" | "recusado";
export type WhatsappDeliveryStatus = "entregue" | "lido" | "falha";
export type CalendarEventCategory = string;

export type CalendarCategoryColor =
  | "indigo"
  | "amber"
  | "emerald"
  | "teal"
  | "rose"
  | "purple"
  | "sky"
  | "orange";

export interface CalendarCategoryItem {
  key: string;
  label: string;
  color: CalendarCategoryColor;
}

export const DEFAULT_CALENDAR_CATEGORIES: CalendarCategoryItem[] = [
  { key: "pedagogico", label: "Pedagógico", color: "indigo" },
  { key: "reuniao", label: "Reunião", color: "amber" },
  { key: "evento", label: "Evento", color: "emerald" },
  { key: "financeiro", label: "Financeiro", color: "teal" },
  { key: "feriado", label: "Feriado", color: "rose" },
];

const VALID_CATEGORY_COLORS = new Set<CalendarCategoryColor>([
  "indigo",
  "amber",
  "emerald",
  "teal",
  "rose",
  "purple",
  "sky",
  "orange",
]);

export function parseCalendarCategories(
  raw: string | null | undefined
): CalendarCategoryItem[] {
  if (!raw) return DEFAULT_CALENDAR_CATEGORIES;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_CALENDAR_CATEGORIES;
    }
    const cleaned: CalendarCategoryItem[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const key =
        typeof item.key === "string"
          ? item.key
              .trim()
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-z0-9_-]+/g, "-")
              .replace(/^-+|-+$/g, "")
              .slice(0, 40)
          : "";
      const label =
        typeof item.label === "string" ? item.label.trim().slice(0, 48) : "";
      const color: CalendarCategoryColor = VALID_CATEGORY_COLORS.has(item.color)
        ? item.color
        : "indigo";
      if (!key || !label || seen.has(key)) continue;
      seen.add(key);
      cleaned.push({ key, label, color });
    }
    return cleaned.length > 0 ? cleaned : DEFAULT_CALENDAR_CATEGORIES;
  } catch {
    return DEFAULT_CALENDAR_CATEGORIES;
  }
}

export interface PedagogicalCriteria {
  atencaoNotaMin: number; // abaixo disso = atenção (padrão 6.0)
  atencaoFrequenciaMin: number; // abaixo disso = atenção (padrão 75)
  destaqueNotaMin: number; // igual ou acima = destaque (padrão 8.0)
  destaqueFrequenciaMin: number; // igual ou acima = destaque (padrão 90)
  exigirTodasDisciplinasDestaque: boolean; // padrão true
}

export const DEFAULT_PEDAGOGICAL_CRITERIA: PedagogicalCriteria = {
  atencaoNotaMin: 6.0,
  atencaoFrequenciaMin: 75,
  destaqueNotaMin: 8.0,
  destaqueFrequenciaMin: 90,
  exigirTodasDisciplinasDestaque: true,
};

function clampNum(val: unknown, min: number, max: number, fallback: number, decimals = 1): number {
  const n = typeof val === "number" ? val : typeof val === "string" ? Number(val.replace(",", ".")) : NaN;
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.min(max, Math.max(min, n));
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

export function parsePedagogicalCriteria(
  raw: string | null | undefined
): PedagogicalCriteria {
  if (!raw) return DEFAULT_PEDAGOGICAL_CRITERIA;
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== "object") {
      return DEFAULT_PEDAGOGICAL_CRITERIA;
    }
    const atencaoNotaMin = clampNum(
      parsed.atencaoNotaMin,
      0,
      10,
      DEFAULT_PEDAGOGICAL_CRITERIA.atencaoNotaMin,
      1
    );
    const destaqueNotaMin = Math.max(
      atencaoNotaMin,
      clampNum(
        parsed.destaqueNotaMin,
        0,
        10,
        DEFAULT_PEDAGOGICAL_CRITERIA.destaqueNotaMin,
        1
      )
    );
    const atencaoFrequenciaMin = clampNum(
      parsed.atencaoFrequenciaMin,
      0,
      100,
      DEFAULT_PEDAGOGICAL_CRITERIA.atencaoFrequenciaMin,
      0
    );
    const destaqueFrequenciaMin = Math.max(
      atencaoFrequenciaMin,
      clampNum(
        parsed.destaqueFrequenciaMin,
        0,
        100,
        DEFAULT_PEDAGOGICAL_CRITERIA.destaqueFrequenciaMin,
        0
      )
    );
    const exigirTodasDisciplinasDestaque =
      typeof parsed.exigirTodasDisciplinasDestaque === "boolean"
        ? parsed.exigirTodasDisciplinasDestaque
        : DEFAULT_PEDAGOGICAL_CRITERIA.exigirTodasDisciplinasDestaque;

    return {
      atencaoNotaMin,
      atencaoFrequenciaMin,
      destaqueNotaMin,
      destaqueFrequenciaMin,
      exigirTodasDisciplinasDestaque,
    };
  } catch {
    return DEFAULT_PEDAGOGICAL_CRITERIA;
  }
}
export type OccurrenceCategory = "elogio" | "recado" | "atencao" | "ocorrencia";

export interface CalendarEventRecord {
  id: string;
  schoolId: string;
  titulo: string;
  data: string;
  horario: string | null;
  tipo: CalendarEventCategory;
  detalhe: string | null;
  publico: string;
  createdBy: string;
  createdAt?: string;
}

export interface StudentOccurrenceRecord {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  classroomName: string | null;
  teacherName: string;
  tipo: OccurrenceCategory;
  titulo: string;
  descricao: string;
  data: string;
  visibleToFamily: boolean;
  createdAt?: string;
}

export interface WhatsappRuleRecord {
  id: string;
  schoolId: string;
  code: string;
  titulo: string;
  ativo: boolean;
  diasOffset: number;
  template: string;
  categoria: string;
}

export interface WhatsappLogRecord {
  id: string;
  schoolId: string;
  invoiceId: string | null;
  studentName: string;
  recipientName: string;
  phone: string;
  ruleCode: string;
  message: string;
  status: WhatsappDeliveryStatus;
  createdAt: string;
}

export interface WhatsappQueueItem {
  invoiceId: string;
  studentName: string;
  classroomName: string | null;
  recipientName: string;
  phone: string;
  descricao: string;
  valorFinal: number;
  vencimento: string;
  invoiceStatus: InvoiceStatus;
  recommendedRuleCode: string;
  previewMessage: string;
  pixCopiaECola: string | null;
}

export interface AnnouncementResponseDto {
  id: string;
  studentId: string;
  studentName: string;
  classroomName: string | null;
  guardianName: string;
  readAt: string | null;
  authStatus: AuthorizationDecision | null;
  signedBy: string | null;
  signedAt: string | null;
  observacao: string | null;
}

export interface AnnouncementRecord {
  id: string;
  schoolId: string;
  titulo: string;
  conteudo: string;
  tipo: AnnouncementType;
  urgente: boolean;
  canal: string;
  targetClassroomId: string | null;
  targetClassroomName: string | null;
  eventDate: string | null;
  createdBy: string;
  createdAt: string;
  totalRecipients: number;
  readCount: number;
  authorizedCount: number;
  declinedCount: number;
  pendingAuthCount: number;
  myResponse?: {
    readAt: string | null;
    authStatus: AuthorizationDecision | null;
    signedBy: string | null;
    signedAt: string | null;
    observacao: string | null;
  } | null;
  responses?: AnnouncementResponseDto[];
}

export interface InvoiceRecord {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  studentMatricula: string;
  classroomName: string | null;
  financialGuardianName: string;
  financialGuardianCpf: string | null;
  financialGuardianPhone: string;
  competencia: string;
  descricao: string;
  valor: number;
  desconto: number;
  valorFinal: number;
  vencimento: string;
  status: InvoiceStatus;
  formaPagamento: PaymentMethod | null;
  pagoEm: string | null;
  pixCopiaECola: string | null;
  observacao: string | null;
  daysOverdue?: number;
  multa?: number;
  juros?: number;
  valorAtualizado?: number;
  createdAt?: string;
}

export const BIMESTRES = [
  "1º Bimestre",
  "2º Bimestre",
  "3º Bimestre",
  "4º Bimestre",
] as const;

export type BimestreOption = (typeof BIMESTRES)[number];

export interface AttendanceRecordDto {
  id?: string;
  studentId: string;
  date: string;
  disciplina: string;
  status: AttendanceStatus;
  observacao: string | null;
}

export interface StudentAttendanceStats {
  studentId: string;
  totalClasses: number;
  presentCount: number;
  absentCount: number;
  justifiedCount: number;
  frequencyPct: number;
}

export interface GradeRecordDto {
  id?: string;
  studentId: string;
  bimestre: BimestreOption;
  disciplina: string;
  nota1: number | null;
  nota2: number | null;
  recuperacao: number | null;
  media: number | null;
  observacao: string | null;
}

export interface TeacherClassroomAssignment {
  classroomId: string;
  classroomName: string;
  etapa: EducationStage;
  turno: string;
  role: "regente" | "disciplina";
  disciplina?: string;
}

export interface TeacherRecord {
  id: string;
  schoolId: string;
  nome: string;
  email: string | null;
  telefone: string | null;
  formacao: string | null;
  tipoAtuacao: TeacherType;
  disciplinas: string[];
  cargaHoraria: number;
  status: TeacherStatus;
  observacoes: string | null;
  assignedClassrooms: TeacherClassroomAssignment[];
  createdAt?: string;
  updatedAt?: string;
}

export interface SubjectAssignment {
  disciplina: string;
  professor: string;
}

export interface ClassroomRecord {
  id: string;
  schoolId: string;
  nome: string;
  etapa: EducationStage;
  serie: string;
  turno: string;
  anoLetivo: string;
  capacidade: number;
  teachingModel: TeachingModel;
  regentTeacherName: string | null;
  subjectAssignments: SubjectAssignment[];
  activeStudentsCount: number;
  totalStudentsCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudentRecord {
  id: string;
  schoolId: string;
  classroomId: string | null;
  classroom?: {
    id: string;
    nome: string;
    serie: string;
    etapa: EducationStage;
    turno: string;
    teachingModel: TeachingModel;
  } | null;
  matricula: string;
  nome: string;
  dataNascimento: string | null;
  status: StudentStatus;
  observacoes: string | null;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianEmail: string | null;
  sameFinancialGuardian: boolean;
  financialGuardianName: string | null;
  financialGuardianCpf: string | null;
  financialGuardianPhone: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export const EDUCATION_STAGES: {
  id: EducationStage;
  label: string;
  shortLabel: string;
  defaultTeachingModel: TeachingModel;
  helperText: string;
  series: string[];
}[] = [
  {
    id: "infantil",
    label: "Educação Infantil",
    shortLabel: "Infantil",
    defaultTeachingModel: "polivalente",
    helperText: "Padrão: 1 professor regente polivalente por turma",
    series: ["Berçário", "Maternal I", "Maternal II", "Pré I", "Pré II"],
  },
  {
    id: "fund1",
    label: "Fundamental I (1º ao 5º ano)",
    shortLabel: "Fund. I (1º–5º)",
    defaultTeachingModel: "polivalente",
    helperText: "Padrão: 1 professor regente único até o 5º ano",
    series: ["1º Ano", "2º Ano", "3º Ano", "4º Ano", "5º Ano"],
  },
  {
    id: "fund2",
    label: "Fundamental II (6º ao 9º ano)",
    shortLabel: "Fund. II (6º–9º)",
    defaultTeachingModel: "disciplinas",
    helperText: "Padrão: vários professores por disciplina a partir do 6º ano",
    series: ["6º Ano", "7º Ano", "8º Ano", "9º Ano"],
  },
  {
    id: "medio",
    label: "Ensino Médio",
    shortLabel: "Ensino Médio",
    defaultTeachingModel: "disciplinas",
    helperText: "Padrão: vários professores por disciplina",
    series: ["1ª Série EM", "2ª Série EM", "3ª Série EM"],
  },
];

export const DEFAULT_BNCC_SUBJECTS = [
  "Língua Portuguesa",
  "Matemática",
  "Ciências",
  "História",
  "Geografia",
  "Língua Inglesa",
  "Educação Física",
  "Artes",
];

export const ALL_SUBJECT_SUGGESTIONS = [
  ...DEFAULT_BNCC_SUBJECTS,
  "Física",
  "Química",
  "Biologia",
  "Redação",
  "Filosofia",
  "Sociologia",
];

export const TURNO_OPTIONS = ["Manhã", "Tarde", "Integral", "Noite"] as const;

export const GUARDIAN_RELATIONS = [
  "Mãe",
  "Pai",
  "Avó/Avô",
  "Tio/Tia",
  "Responsável Legal",
] as const;

export function getDefaultTeachingModel(etapa: EducationStage): TeachingModel {
  return etapa === "infantil" || etapa === "fund1" ? "polivalente" : "disciplinas";
}

export function normalizeStage(value: unknown): EducationStage {
  if (
    value === "infantil" ||
    value === "fund1" ||
    value === "fund2" ||
    value === "medio"
  ) {
    return value;
  }
  return "fund1";
}

export function normalizeTeachingModel(
  value: unknown,
  etapa: EducationStage
): TeachingModel {
  if (value === "polivalente" || value === "disciplinas") {
    return value;
  }
  return getDefaultTeachingModel(etapa);
}

export function normalizeStudentStatus(value: unknown): StudentStatus {
  if (value === "ativo" || value === "inativo" || value === "transferido") {
    return value;
  }
  return "ativo";
}

export function normalizeTeacherType(value: unknown): TeacherType {
  if (value === "polivalente" || value === "disciplinas" || value === "ambos") {
    return value;
  }
  return "polivalente";
}

export function normalizeTeacherStatus(value: unknown): TeacherStatus {
  if (value === "ativo" || value === "afastado" || value === "inativo") {
    return value;
  }
  return "ativo";
}

export function normalizeAttendanceStatus(value: unknown): AttendanceStatus {
  if (value === "presente" || value === "falta" || value === "justificada") {
    return value;
  }
  return "presente";
}

export function normalizeBimestre(value: unknown): BimestreOption {
  if (
    value === "1º Bimestre" ||
    value === "2º Bimestre" ||
    value === "3º Bimestre" ||
    value === "4º Bimestre"
  ) {
    return value;
  }
  return "2º Bimestre";
}

export function normalizeInvoiceStatus(value: unknown): InvoiceStatus {
  if (
    value === "pago" ||
    value === "pendente" ||
    value === "atrasado" ||
    value === "cancelado"
  ) {
    return value;
  }
  return "pendente";
}

export function normalizePaymentMethod(value: unknown): PaymentMethod | null {
  if (
    value === "pix" ||
    value === "boleto" ||
    value === "cartao" ||
    value === "dinheiro" ||
    value === "transferencia"
  ) {
    return value;
  }
  return null;
}

export function getDefaultTuitionByStage(etapa?: string | null): number {
  switch (etapa) {
    case "infantil":
      return 650;
    case "fund1":
      return 690;
    case "fund2":
      return 750;
    case "medio":
      return 860;
    default:
      return 700;
  }
}

export function formatCompetenciaLabel(competencia: string): string {
  const [year, month] = competencia.split("-");
  const months = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
  ];
  const idx = Number(month) - 1;
  if (idx >= 0 && idx < 12 && year) {
    return `${months[idx]}/${year}`;
  }
  return competencia;
}

export function generatePixPayload(params: {
  schoolName: string;
  valorFinal: number;
  competencia: string;
  txid: string;
}): string {
  const merchant = params.schoolName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .toUpperCase()
    .slice(0, 22)
    .trim();
  const amount = params.valorFinal.toFixed(2);
  const txid = params.txid.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 18);
  return `00020126580014BR.GOV.BCB.PIX0136financeiro@${merchant.toLowerCase().replace(/\s+/g, "")}.edu.br52040000530398654${String(amount.length).padStart(2, "0")}${amount}5802BR59${String(merchant.length).padStart(2, "0")}${merchant}6009SAO PAULO62${String(txid.length + 4).padStart(2, "0")}05${String(txid.length).padStart(2, "0")}${txid}6304A1B2`;
}

export function clampGrade(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(num) || !Number.isFinite(num)) return null;
  const clamped = Math.max(0, Math.min(10, num));
  return Math.round(clamped * 10) / 10;
}

export function calculateGradeAverage(
  nota1: number | null,
  nota2: number | null,
  recuperacao: number | null
): number | null {
  let base: number | null = null;
  if (nota1 !== null && nota2 !== null) {
    base = (nota1 + nota2) / 2;
  } else if (nota1 !== null) {
    base = nota1;
  } else if (nota2 !== null) {
    base = nota2;
  }

  if (base === null) return null;

  let finalAvg = base;
  if (recuperacao !== null && recuperacao > base) {
    finalAvg = Math.max(base, (base + recuperacao) / 2);
  }

  return Math.round(finalAvg * 10) / 10;
}

export function parseTeacherSubjects(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Array.from(
        new Set(
          parsed
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim())
            .filter((item) => item.length > 0)
        )
      );
    }
  } catch {
    // ignore invalid JSON
  }
  return [];
}

export function computeTeacherAssignments(
  teacherName: string,
  classrooms: {
    id: string;
    nome: string;
    etapa: string;
    turno: string;
    teachingModel: string;
    regentTeacherName: string | null;
    subjectAssignments: string;
  }[]
): TeacherClassroomAssignment[] {
  const normalizedTarget = teacherName.trim().toLowerCase();
  if (!normalizedTarget) return [];

  const assignments: TeacherClassroomAssignment[] = [];

  for (const c of classrooms) {
    const etapa = normalizeStage(c.etapa);
    if (
      c.regentTeacherName &&
      c.regentTeacherName.trim().toLowerCase() === normalizedTarget
    ) {
      assignments.push({
        classroomId: c.id,
        classroomName: c.nome,
        etapa,
        turno: c.turno,
        role: "regente",
      });
    }

    const subjects = parseSubjectAssignments(c.subjectAssignments);
    for (const s of subjects) {
      if (s.professor.trim().toLowerCase() === normalizedTarget) {
        assignments.push({
          classroomId: c.id,
          classroomName: c.nome,
          etapa,
          turno: c.turno,
          role: "disciplina",
          disciplina: s.disciplina,
        });
      }
    }
  }

  return assignments;
}

export function serializeTeacher(
  row: {
    id: string;
    schoolId: string;
    nome: string;
    email: string | null;
    telefone: string | null;
    formacao: string | null;
    tipoAtuacao: string;
    disciplinas: string;
    cargaHoraria: number;
    status: string;
    observacoes: string | null;
    createdAt: Date;
    updatedAt: Date;
  },
  classrooms: {
    id: string;
    nome: string;
    etapa: string;
    turno: string;
    teachingModel: string;
    regentTeacherName: string | null;
    subjectAssignments: string;
  }[] = []
): TeacherRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    nome: row.nome,
    email: row.email,
    telefone: row.telefone,
    formacao: row.formacao,
    tipoAtuacao: normalizeTeacherType(row.tipoAtuacao),
    disciplinas: parseTeacherSubjects(row.disciplinas),
    cargaHoraria: row.cargaHoraria,
    status: normalizeTeacherStatus(row.status),
    observacoes: row.observacoes,
    assignedClassrooms: computeTeacherAssignments(row.nome, classrooms),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function parseSubjectAssignments(raw: string): SubjectAssignment[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter(
          (item): item is SubjectAssignment =>
            typeof item === "object" &&
            item !== null &&
            typeof item.disciplina === "string" &&
            item.disciplina.trim().length > 0
        )
        .map((item) => ({
          disciplina: item.disciplina.trim(),
          professor: typeof item.professor === "string" ? item.professor.trim() : "",
        }));
    }
  } catch {
    // ignore invalid JSON
  }
  return [];
}

export function serializeClassroom(row: {
  id: string;
  schoolId: string;
  nome: string;
  etapa: string;
  serie: string;
  turno: string;
  anoLetivo: string;
  capacidade: number;
  teachingModel: string;
  regentTeacherName: string | null;
  subjectAssignments: string;
  createdAt: Date;
  updatedAt: Date;
  students?: { status: string }[];
}): ClassroomRecord {
  const etapa = normalizeStage(row.etapa);
  const students = row.students ?? [];
  const activeStudentsCount = students.filter((s) => s.status === "ativo").length;

  return {
    id: row.id,
    schoolId: row.schoolId,
    nome: row.nome,
    etapa,
    serie: row.serie,
    turno: row.turno,
    anoLetivo: row.anoLetivo,
    capacidade: row.capacidade,
    teachingModel: normalizeTeachingModel(row.teachingModel, etapa),
    regentTeacherName: row.regentTeacherName,
    subjectAssignments: parseSubjectAssignments(row.subjectAssignments),
    activeStudentsCount,
    totalStudentsCount: students.length,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeStudent(row: {
  id: string;
  schoolId: string;
  classroomId: string | null;
  classroom?: {
    id: string;
    nome: string;
    serie: string;
    etapa: string;
    turno: string;
    teachingModel: string;
  } | null;
  matricula: string;
  nome: string;
  dataNascimento: string | null;
  status: string;
  observacoes: string | null;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianEmail: string | null;
  sameFinancialGuardian: boolean;
  financialGuardianName: string | null;
  financialGuardianCpf: string | null;
  financialGuardianPhone: string | null;
  createdAt: Date;
  updatedAt: Date;
}): StudentRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    classroomId: row.classroomId,
    classroom: row.classroom
      ? {
          id: row.classroom.id,
          nome: row.classroom.nome,
          serie: row.classroom.serie,
          etapa: normalizeStage(row.classroom.etapa),
          turno: row.classroom.turno,
          teachingModel: normalizeTeachingModel(
            row.classroom.teachingModel,
            normalizeStage(row.classroom.etapa)
          ),
        }
      : null,
    matricula: row.matricula,
    nome: row.nome,
    dataNascimento: row.dataNascimento,
    status: normalizeStudentStatus(row.status),
    observacoes: row.observacoes,
    guardianName: row.guardianName,
    guardianRelation: row.guardianRelation,
    guardianPhone: row.guardianPhone,
    guardianEmail: row.guardianEmail,
    sameFinancialGuardian: row.sameFinancialGuardian,
    financialGuardianName: row.financialGuardianName,
    financialGuardianCpf: row.financialGuardianCpf,
    financialGuardianPhone: row.financialGuardianPhone,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function syncSchoolActiveStudentsCount(schoolId: string): Promise<number> {
  const activeCount = await prisma.student.count({
    where: { schoolId, status: "ativo" },
  });
  await prisma.school.update({
    where: { id: schoolId },
    data: { activeStudentsCount: activeCount },
  });
  return activeCount;
}

const globalForSeedCache = globalThis as unknown as {
  __geSeededSchools?: Set<string>;
  __geInFlightSeeds?: Map<string, Promise<void>>;
};

const seededSchools =
  globalForSeedCache.__geSeededSchools ?? new Set<string>();
const inFlightSeeds =
  globalForSeedCache.__geInFlightSeeds ?? new Map<string, Promise<void>>();

if (!globalForSeedCache.__geSeededSchools) {
  globalForSeedCache.__geSeededSchools = seededSchools;
}
if (!globalForSeedCache.__geInFlightSeeds) {
  globalForSeedCache.__geInFlightSeeds = inFlightSeeds;
}

async function createDemoAcademicRecords(
  schoolId: string,
  anoLetivo: string
): Promise<void> {
  const cPre2 = await prisma.classroom.create({
    data: {
      schoolId,
      nome: "Pré II A",
      etapa: "infantil",
      serie: "Pré II",
      turno: "Manhã",
      anoLetivo,
      capacidade: 20,
      teachingModel: "polivalente",
      regentTeacherName: "Profa. Camila Rocha",
      subjectAssignments: "[]",
    },
  });

  const c3Ano = await prisma.classroom.create({
    data: {
      schoolId,
      nome: "3º Ano A",
      etapa: "fund1",
      serie: "3º Ano",
      turno: "Manhã",
      anoLetivo,
      capacidade: 25,
      teachingModel: "polivalente",
      regentTeacherName: "Profa. Juliana Mendes",
      subjectAssignments: "[]",
    },
  });

  const c5Ano = await prisma.classroom.create({
    data: {
      schoolId,
      nome: "5º Ano A",
      etapa: "fund1",
      serie: "5º Ano",
      turno: "Manhã",
      anoLetivo,
      capacidade: 28,
      teachingModel: "polivalente",
      regentTeacherName: "Profa. Beatriz Lima",
      subjectAssignments: "[]",
    },
  });

  const c6Ano = await prisma.classroom.create({
    data: {
      schoolId,
      nome: "6º Ano A",
      etapa: "fund2",
      serie: "6º Ano",
      turno: "Tarde",
      anoLetivo,
      capacidade: 30,
      teachingModel: "disciplinas",
      regentTeacherName: null,
      subjectAssignments: JSON.stringify([
        { disciplina: "Língua Portuguesa", professor: "Profa. Helena Duarte" },
        { disciplina: "Matemática", professor: "Prof. Carlos Eduardo" },
        { disciplina: "Ciências", professor: "Profa. Renata Nogueira" },
        { disciplina: "História", professor: "Prof. Marcos Vinicius" },
        { disciplina: "Geografia", professor: "Prof. Thiago Bastos" },
        { disciplina: "Língua Inglesa", professor: "Profa. Larissa Prado" },
      ]),
    },
  });

  const c8Ano = await prisma.classroom.create({
    data: {
      schoolId,
      nome: "8º Ano A",
      etapa: "fund2",
      serie: "8º Ano",
      turno: "Tarde",
      anoLetivo,
      capacidade: 30,
      teachingModel: "disciplinas",
      regentTeacherName: null,
      subjectAssignments: JSON.stringify([
        { disciplina: "Língua Portuguesa", professor: "Profa. Helena Duarte" },
        { disciplina: "Matemática", professor: "Prof. Carlos Eduardo" },
        { disciplina: "Ciências", professor: "Profa. Renata Nogueira" },
        { disciplina: "História", professor: "Prof. Marcos Vinicius" },
        { disciplina: "Geografia", professor: "Prof. Thiago Bastos" },
        { disciplina: "Educação Física", professor: "Prof. Rodrigo Teles" },
      ]),
    },
  });

  const c1EM = await prisma.classroom.create({
    data: {
      schoolId,
      nome: "1ª Série EM A",
      etapa: "medio",
      serie: "1ª Série EM",
      turno: "Manhã",
      anoLetivo,
      capacidade: 32,
      teachingModel: "disciplinas",
      regentTeacherName: null,
      subjectAssignments: JSON.stringify([
        { disciplina: "Língua Portuguesa", professor: "Profa. Helena Duarte" },
        { disciplina: "Matemática", professor: "Prof. Carlos Eduardo" },
        { disciplina: "Física", professor: "Prof. André Cavalcanti" },
        { disciplina: "Química", professor: "Profa. Patrícia Lemos" },
        { disciplina: "Biologia", professor: "Profa. Vanessa Moura" },
        { disciplina: "História", professor: "Prof. Marcos Vinicius" },
        { disciplina: "Geografia", professor: "Prof. Gustavo Amaral" },
        { disciplina: "Língua Inglesa", professor: "Profa. Larissa Prado" },
      ]),
    },
  });

  const sampleStudents = [
    {
      classroomId: cPre2.id,
      matricula: `${anoLetivo}-0001`,
      nome: "Sofia Alencar",
      dataNascimento: "2021-04-12",
      status: "ativo",
      observacoes: "Alergia leve a lactose",
      guardianName: "Patrícia Alencar",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 99812-3401",
      guardianEmail: "patricia.alencar@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: cPre2.id,
      matricula: `${anoLetivo}-0002`,
      nome: "Miguel Ferreira",
      dataNascimento: "2021-08-23",
      status: "ativo",
      observacoes: null,
      guardianName: "Rafael Ferreira",
      guardianRelation: "Pai",
      guardianPhone: "(11) 99745-2210",
      guardianEmail: "rafael.ferreira@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: c3Ano.id,
      matricula: `${anoLetivo}-0003`,
      nome: "Laura Martins",
      dataNascimento: "2018-02-19",
      status: "ativo",
      observacoes: null,
      guardianName: "Camila Martins",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 99611-8890",
      guardianEmail: "camila.martins@email.com",
      sameFinancialGuardian: false,
      financialGuardianName: "Eduardo Martins",
      financialGuardianCpf: "321.654.987-00",
      financialGuardianPhone: "(11) 99611-8891",
    },
    {
      classroomId: c3Ano.id,
      matricula: `${anoLetivo}-0004`,
      nome: "Pedro Henrique Souza",
      dataNascimento: "2018-09-05",
      status: "ativo",
      observacoes: "Usa óculos para leitura",
      guardianName: "Aline Souza",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 99540-1122",
      guardianEmail: "aline.souza@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: c5Ano.id,
      matricula: `${anoLetivo}-0005`,
      nome: "Lucas Costa",
      dataNascimento: "2016-05-14",
      status: "ativo",
      observacoes: null,
      guardianName: "Fernanda Costa",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 99432-7765",
      guardianEmail: "fernanda.costa@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: c5Ano.id,
      matricula: `${anoLetivo}-0006`,
      nome: "Beatriz Nogueira",
      dataNascimento: "2016-11-30",
      status: "ativo",
      observacoes: null,
      guardianName: "Roberto Nogueira",
      guardianRelation: "Pai",
      guardianPhone: "(11) 99321-6654",
      guardianEmail: "roberto.nogueira@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: c6Ano.id,
      matricula: `${anoLetivo}-0007`,
      nome: "Gabriel Oliveira",
      dataNascimento: "2015-03-08",
      status: "ativo",
      observacoes: "Transição para múltiplos professores — acompanhamento de agenda",
      guardianName: "Mariana Oliveira",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 99210-5543",
      guardianEmail: "mariana.oliveira@email.com",
      sameFinancialGuardian: false,
      financialGuardianName: "José Carlos Oliveira",
      financialGuardianCpf: "145.889.230-12",
      financialGuardianPhone: "(11) 99210-5500",
    },
    {
      classroomId: c6Ano.id,
      matricula: `${anoLetivo}-0008`,
      nome: "Isabela Ribeiro",
      dataNascimento: "2015-07-21",
      status: "ativo",
      observacoes: null,
      guardianName: "Tatiana Ribeiro",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 99105-4432",
      guardianEmail: "tatiana.ribeiro@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: c8Ano.id,
      matricula: `${anoLetivo}-0009`,
      nome: "Matheus Carvalho",
      dataNascimento: "2013-01-17",
      status: "ativo",
      observacoes: null,
      guardianName: "Sérgio Carvalho",
      guardianRelation: "Pai",
      guardianPhone: "(11) 98994-3321",
      guardianEmail: "sergio.carvalho@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: c8Ano.id,
      matricula: `${anoLetivo}-0010`,
      nome: "Júlia Fernandes",
      dataNascimento: "2013-10-02",
      status: "transferido",
      observacoes: "Transferência solicitada em Março/2026",
      guardianName: "Cláudia Fernandes",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 98883-2210",
      guardianEmail: "claudia.fernandes@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: c1EM.id,
      matricula: `${anoLetivo}-0011`,
      nome: "Henrique Duarte",
      dataNascimento: "2011-06-11",
      status: "ativo",
      observacoes: "Participa da olimpíada de Matemática (OBMEP)",
      guardianName: "Marcelo Duarte",
      guardianRelation: "Pai",
      guardianPhone: "(11) 98712-9045",
      guardianEmail: "marcelo.duarte@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: c1EM.id,
      matricula: `${anoLetivo}-0012`,
      nome: "Valentina Teixeira",
      dataNascimento: "2011-09-27",
      status: "ativo",
      observacoes: null,
      guardianName: "Luciana Teixeira",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 98601-7721",
      guardianEmail: "luciana.teixeira@email.com",
      sameFinancialGuardian: false,
      financialGuardianName: "Ricardo Teixeira",
      financialGuardianCpf: "289.412.605-44",
      financialGuardianPhone: "(11) 98601-7700",
    },
    {
      classroomId: c1EM.id,
      matricula: `${anoLetivo}-0013`,
      nome: "Cauã Barbosa",
      dataNascimento: "2011-02-04",
      status: "inativo",
      observacoes: "Matrícula trancada temporariamente pela família",
      guardianName: "Renata Barbosa",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 98530-6612",
      guardianEmail: "renata.barbosa@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: c5Ano.id,
      matricula: `${anoLetivo}-0014`,
      nome: "Helena Vasconcelos",
      dataNascimento: "2016-08-19",
      status: "ativo",
      observacoes: "Autorizada a sair com a avó materna às terças e quintas",
      guardianName: "Cristina Vasconcelos",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 98422-1198",
      guardianEmail: "cristina.vasconcelos@email.com",
      sameFinancialGuardian: true,
    },
    {
      classroomId: c3Ano.id,
      matricula: `${anoLetivo}-0015`,
      nome: "Lara Costa",
      dataNascimento: "2018-06-22",
      status: "ativo",
      observacoes: "Irmã de Lucas Costa (5º Ano A) — desconto família aplicado",
      guardianName: "Fernanda Costa",
      guardianRelation: "Mãe",
      guardianPhone: "(11) 99432-7765",
      guardianEmail: "fernanda.costa@email.com",
      sameFinancialGuardian: true,
    },
  ];

  for (const s of sampleStudents) {
    await prisma.student.create({
      data: {
        schoolId,
        ...s,
      },
    });
  }

  await syncSchoolActiveStudentsCount(schoolId);
}

const DEMO_TEACHERS = [
  {
    nome: "Profa. Camila Rocha",
    email: "camila.rocha@escola.edu.br",
    telefone: "(11) 99102-1101",
    formacao: "Pedagogia • Pós em Educação Infantil",
    tipoAtuacao: "polivalente",
    disciplinas: ["Alfabetização", "Artes"],
    cargaHoraria: 25,
    status: "ativo",
    observacoes: "Regente de referência para adaptação da Educação Infantil.",
  },
  {
    nome: "Profa. Juliana Mendes",
    email: "juliana.mendes@escola.edu.br",
    telefone: "(11) 99102-1102",
    formacao: "Pedagogia • Psicopedagogia",
    tipoAtuacao: "polivalente",
    disciplinas: ["Língua Portuguesa", "Matemática"],
    cargaHoraria: 25,
    status: "ativo",
    observacoes: null,
  },
  {
    nome: "Profa. Beatriz Lima",
    email: "beatriz.lima@escola.edu.br",
    telefone: "(11) 99102-1103",
    formacao: "Pedagogia • Especialista em Fund. I",
    tipoAtuacao: "ambos",
    disciplinas: ["Língua Portuguesa", "Ciências", "Redação"],
    cargaHoraria: 30,
    status: "ativo",
    observacoes: "Acompanha projetos de transição do 5º para o 6º ano.",
  },
  {
    nome: "Profa. Helena Duarte",
    email: "helena.duarte@escola.edu.br",
    telefone: "(11) 99102-1104",
    formacao: "Letras (Português/Literatura)",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Língua Portuguesa", "Redação"],
    cargaHoraria: 32,
    status: "ativo",
    observacoes: "Coordenadora da olimpíada de redação.",
  },
  {
    nome: "Prof. Carlos Eduardo",
    email: "carlos.eduardo@escola.edu.br",
    telefone: "(11) 99102-1105",
    formacao: "Licenciatura em Matemática",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Matemática"],
    cargaHoraria: 36,
    status: "ativo",
    observacoes: "Responsável pelo clube de preparação para a OBMEP.",
  },
  {
    nome: "Profa. Renata Nogueira",
    email: "renata.nogueira@escola.edu.br",
    telefone: "(11) 99102-1106",
    formacao: "Ciências Biológicas",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Ciências", "Biologia"],
    cargaHoraria: 24,
    status: "ativo",
    observacoes: null,
  },
  {
    nome: "Prof. Marcos Vinicius",
    email: "marcos.vinicius@escola.edu.br",
    telefone: "(11) 99102-1107",
    formacao: "Licenciatura em História",
    tipoAtuacao: "disciplinas",
    disciplinas: ["História", "Sociologia"],
    cargaHoraria: 28,
    status: "ativo",
    observacoes: null,
  },
  {
    nome: "Prof. Thiago Bastos",
    email: "thiago.bastos@escola.edu.br",
    telefone: "(11) 99102-1108",
    formacao: "Licenciatura em Geografia",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Geografia"],
    cargaHoraria: 20,
    status: "ativo",
    observacoes: null,
  },
  {
    nome: "Profa. Larissa Prado",
    email: "larissa.prado@escola.edu.br",
    telefone: "(11) 99102-1109",
    formacao: "Letras — Inglês • Certificação Cambridge",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Língua Inglesa"],
    cargaHoraria: 24,
    status: "ativo",
    observacoes: null,
  },
  {
    nome: "Prof. Rodrigo Teles",
    email: "rodrigo.teles@escola.edu.br",
    telefone: "(11) 99102-1110",
    formacao: "Educação Física (Licenciatura)",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Educação Física"],
    cargaHoraria: 20,
    status: "ativo",
    observacoes: "Organiza os jogos interclasses do semestre.",
  },
  {
    nome: "Prof. André Cavalcanti",
    email: "andre.cavalcanti@escola.edu.br",
    telefone: "(11) 99102-1111",
    formacao: "Licenciatura em Física",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Física", "Matemática"],
    cargaHoraria: 18,
    status: "ativo",
    observacoes: null,
  },
  {
    nome: "Profa. Patrícia Lemos",
    email: "patricia.lemos@escola.edu.br",
    telefone: "(11) 99102-1112",
    formacao: "Licenciatura em Química",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Química", "Ciências"],
    cargaHoraria: 18,
    status: "ativo",
    observacoes: null,
  },
  {
    nome: "Profa. Vanessa Moura",
    email: "vanessa.moura@escola.edu.br",
    telefone: "(11) 99102-1113",
    formacao: "Ciências Biológicas • Mestrado em Genética",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Biologia"],
    cargaHoraria: 16,
    status: "ativo",
    observacoes: null,
  },
  {
    nome: "Prof. Gustavo Amaral",
    email: "gustavo.amaral@escola.edu.br",
    telefone: "(11) 99102-1114",
    formacao: "Geografia e Atualidades",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Geografia", "Filosofia"],
    cargaHoraria: 16,
    status: "ativo",
    observacoes: null,
  },
  {
    nome: "Profa. Débora Santana",
    email: "debora.santana@escola.edu.br",
    telefone: "(11) 99102-1115",
    formacao: "Artes Visuais",
    tipoAtuacao: "disciplinas",
    disciplinas: ["Artes"],
    cargaHoraria: 16,
    status: "afastado",
    observacoes: "Licença-maternidade — retorno previsto no próximo bimestre.",
  },
];

async function createDemoTeachers(schoolId: string): Promise<void> {
  for (const t of DEMO_TEACHERS) {
    await prisma.teacher.create({
      data: {
        schoolId,
        nome: t.nome,
        email: t.email,
        telefone: t.telefone,
        formacao: t.formacao,
        tipoAtuacao: t.tipoAtuacao,
        disciplinas: JSON.stringify(t.disciplinas),
        cargaHoraria: t.cargaHoraria,
        status: t.status,
        observacoes: t.observacoes,
      },
    });
  }
}

function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getRecentSchoolDates(count: number): string[] {
  const dates: string[] = [];
  const cursor = new Date();
  while (dates.length < count) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      dates.push(formatIsoDate(cursor));
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return dates;
}

async function createDemoAttendanceAndGrades(schoolId: string): Promise<void> {
  const classrooms = await prisma.classroom.findMany({
    where: { schoolId },
    include: {
      students: {
        where: { status: "ativo" },
        orderBy: { nome: "asc" },
      },
    },
  });

  if (classrooms.length === 0) return;

  const recentDates = getRecentSchoolDates(3);
  const attendanceBatch: {
    schoolId: string;
    classroomId: string;
    studentId: string;
    date: string;
    disciplina: string;
    status: string;
    observacao: string | null;
  }[] = [];

  const gradeBatch: {
    schoolId: string;
    classroomId: string;
    studentId: string;
    bimestre: string;
    disciplina: string;
    nota1: number | null;
    nota2: number | null;
    recuperacao: number | null;
    media: number | null;
    observacao: string | null;
  }[] = [];

  classrooms.forEach((c, cIdx) => {
    const subjects =
      c.teachingModel === "disciplinas"
        ? parseSubjectAssignments(c.subjectAssignments).map((s) => s.disciplina)
        : ["Geral"];
    const effectiveSubjects = subjects.length > 0 ? subjects : ["Geral"];

    c.students.forEach((student, sIdx) => {
      // Seed 3 recent days of attendance for each subject
      recentDates.forEach((date, dIdx) => {
        effectiveSubjects.forEach((disciplina, subjIdx) => {
          const seed = (cIdx * 7 + sIdx * 13 + dIdx * 5 + subjIdx * 3) % 19;
          let status: AttendanceStatus = "presente";
          let observacao: string | null = null;
          if (seed === 2) {
            status = "falta";
          } else if (seed === 11) {
            status = "justificada";
            observacao = "Atestado médico enviado pela família";
          }
          attendanceBatch.push({
            schoolId,
            classroomId: c.id,
            studentId: student.id,
            date,
            disciplina,
            status,
            observacao,
          });
        });
      });

      // Seed 1º and 2º Bimestre grades for every subject
      (["1º Bimestre", "2º Bimestre"] as const).forEach((bimestre, bIdx) => {
        effectiveSubjects.forEach((disciplina, subjIdx) => {
          const hash = (cIdx * 11 + sIdx * 17 + bIdx * 5 + subjIdx * 7) % 10;
          const n1 = Math.round((5.0 + ((hash * 0.5) % 4.8)) * 10) / 10;
          const n2 = Math.round((5.2 + (((hash + 3) * 0.45) % 4.6)) * 10) / 10;
          const baseAvg = (n1 + n2) / 2;
          const rec =
            baseAvg < 6.0 ? Math.round((6.5 + (hash % 3) * 0.5) * 10) / 10 : null;
          const media = calculateGradeAverage(n1, n2, rec);

          gradeBatch.push({
            schoolId,
            classroomId: c.id,
            studentId: student.id,
            bimestre,
            disciplina,
            nota1: n1,
            nota2: n2,
            recuperacao: rec,
            media,
            observacao:
              rec !== null ? "Recuperação paralela concluída" : null,
          });
        });
      });
    });
  });

  if (attendanceBatch.length > 0) {
    await prisma.attendanceRecord.createMany({ data: attendanceBatch });
  }
  if (gradeBatch.length > 0) {
    await prisma.gradeRecord.createMany({ data: gradeBatch });
  }
}

async function createDemoInvoices(schoolId: string): Promise<void> {
  const school = await prisma.school.findUnique({ where: { id: schoolId } });
  if (!school) return;

  const students = await prisma.student.findMany({
    where: { schoolId, status: "ativo" },
    include: {
      classroom: { select: { etapa: true } },
    },
    orderBy: { nome: "asc" },
  });

  if (students.length === 0) return;

  const months = [
    { competencia: "2026-10", label: "Outubro/2026", vencimento: "2026-10-10" },
    { competencia: "2026-11", label: "Novembro/2026", vencimento: "2026-11-10" },
    { competencia: "2026-12", label: "Dezembro/2026", vencimento: "2026-12-10" },
  ];

  const batch: {
    schoolId: string;
    studentId: string;
    competencia: string;
    descricao: string;
    valor: number;
    desconto: number;
    valorFinal: number;
    vencimento: string;
    status: string;
    formaPagamento: string | null;
    pagoEm: string | null;
    pixCopiaECola: string;
    observacao: string | null;
  }[] = [];

  students.forEach((student, sIdx) => {
    const baseValor = getDefaultTuitionByStage(student.classroom?.etapa);
    const desconto = sIdx % 4 === 0 ? 50 : 0; // 25% of students have a sibling/early-bird discount
    const valorFinal = Math.max(0, baseValor - desconto);

    months.forEach((m, mIdx) => {
      let status: InvoiceStatus = "pago";
      let formaPagamento: PaymentMethod | null = sIdx % 3 === 0 ? "boleto" : "pix";
      let pagoEm: string | null = `${m.competencia}-0${Math.min(9, 4 + (sIdx % 5))}`;
      let vencimento = m.vencimento;
      let observacao: string | null =
        desconto > 0 ? "Desconto pontualidade / irmãos aplicado" : null;

      if (mIdx === 1 && sIdx === 2) {
        status = "atrasado";
        formaPagamento = null;
        pagoEm = null;
        observacao = "Lembrete amigável enviado via WhatsApp";
      } else if (mIdx === 2) {
        // Current month (Dez/2026): realistic mix of pago, atrasado and pendente
        if (sIdx % 5 === 1) {
          status = "atrasado";
          formaPagamento = null;
          pagoEm = null;
          observacao = "Aguardando pagamento via Pix";
        } else if (sIdx % 5 === 3) {
          status = "pendente";
          formaPagamento = null;
          pagoEm = null;
          vencimento = "2026-12-28";
        }
      }

      const txid = `ESC${m.competencia.replace("-", "")}${String(sIdx + 1).padStart(3, "0")}`;
      const pixCopiaECola = generatePixPayload({
        schoolName: school.nome,
        valorFinal,
        competencia: m.competencia,
        txid,
      });

      batch.push({
        schoolId,
        studentId: student.id,
        competencia: m.competencia,
        descricao: `Mensalidade ${m.label}`,
        valor: baseValor,
        desconto,
        valorFinal,
        vencimento,
        status,
        formaPagamento,
        pagoEm,
        pixCopiaECola,
        observacao,
      });
    });
  });

  if (batch.length > 0) {
    await prisma.invoice.createMany({ data: batch });
  }
}

async function createDemoAnnouncements(schoolId: string): Promise<void> {
  const [classrooms, students] = await Promise.all([
    prisma.classroom.findMany({
      where: { schoolId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.student.findMany({
      where: { schoolId, status: "ativo" },
      orderBy: { nome: "asc" },
    }),
  ]);

  if (students.length === 0) return;

  const fifthGrade = classrooms.find((c) => c.nome.includes("5º")) ?? null;

  const a1 = await prisma.announcement.create({
    data: {
      schoolId,
      titulo: "Reunião de Pais e Mestres — Fechamento do 2º Bimestre",
      conteudo:
        "Convidamos todas as famílias para a reunião presencial de entrega de boletins e conversa com os professores no sábado, das 08h30 às 11h30, no Auditório Principal.",
      tipo: "comunicado",
      urgente: false,
      canal: "Portal + WhatsApp",
      targetClassroomId: null,
      targetClassroomName: "Todas as turmas",
      eventDate: "2027-01-09",
      createdBy: "Direção Pedagógica",
    },
  });

  const a2 = await prisma.announcement.create({
    data: {
      schoolId,
      titulo: "Campanha de Rematrícula 2027 com desconto antecipado",
      conteudo:
        "As rematrículas para o ano letivo de 2027 estão abertas com 10% de desconto na 1ª parcela para confirmações realizadas até o dia 20/01 pelo Portal da Família.",
      tipo: "comunicado",
      urgente: false,
      canal: "Portal",
      targetClassroomId: null,
      targetClassroomName: "Todas as turmas",
      eventDate: null,
      createdBy: "Secretaria Escolar",
    },
  });

  const a3 = await prisma.announcement.create({
    data: {
      schoolId,
      titulo: "Autorização: Passeio Cultural ao Museu Catavento",
      conteudo:
        "Solicitamos a assinatura digital do responsável autorizando a participação do aluno no passeio pedagógico ao Museu Catavento com transporte fretado pela escola (saída 08h00, retorno 16h00).",
      tipo: "autorizacao",
      urgente: true,
      canal: "Portal + WhatsApp",
      targetClassroomId: null,
      targetClassroomName: "Todas as turmas",
      eventDate: "2027-01-14",
      createdBy: "Coordenação Pedagógica",
    },
  });

  const a4 = await prisma.announcement.create({
    data: {
      schoolId,
      titulo: "Autorização: Oficina de Robótica & Ciências no Contraturno",
      conteudo:
        "Autorize a permanência do aluno nas oficinas práticas de robótica e experimentos científicos às quartas-feiras (14h às 16h), sem custo adicional na mensalidade.",
      tipo: "autorizacao",
      urgente: false,
      canal: "Portal",
      targetClassroomId: fifthGrade?.id ?? null,
      targetClassroomName: fifthGrade ? fifthGrade.nome : "Todas as turmas",
      eventDate: "2027-01-22",
      createdBy: "Coordenação Pedagógica",
    },
  });

  const responseBatch: {
    announcementId: string;
    studentId: string;
    readAt: Date | null;
    authStatus: string | null;
    signedBy: string | null;
    signedAt: Date | null;
    observacao: string | null;
  }[] = [];

  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  students.forEach((student, idx) => {
    const isLucas = student.nome.toLowerCase().includes("lucas costa");

    // a1: ~70% read (leave Lucas unread so user can test confirming read!)
    if (!isLucas && idx % 3 !== 0) {
      responseBatch.push({
        announcementId: a1.id,
        studentId: student.id,
        readAt: yesterday,
        authStatus: null,
        signedBy: null,
        signedAt: null,
        observacao: null,
      });
    }

    // a2: ~75% read
    if (idx % 4 !== 1) {
      responseBatch.push({
        announcementId: a2.id,
        studentId: student.id,
        readAt: yesterday,
        authStatus: null,
        signedBy: null,
        signedAt: null,
        observacao: null,
      });
    }

    // a3 (Passeio Cultural): ~60% already signed, leave Lucas pending so user can test signing!
    if (!isLucas && idx % 5 !== 0 && idx % 5 !== 2) {
      const declined = idx % 7 === 0;
      responseBatch.push({
        announcementId: a3.id,
        studentId: student.id,
        readAt: yesterday,
        authStatus: declined ? "recusado" : "autorizado",
        signedBy: student.guardianName,
        signedAt: yesterday,
        observacao: declined ? "Compromisso familiar agendado na data." : null,
      });
    }

    // a4 (Robótica): only for target classroom (or all)
    const inTarget = !fifthGrade || student.classroomId === fifthGrade.id;
    if (inTarget && !isLucas && idx % 2 === 0) {
      responseBatch.push({
        announcementId: a4.id,
        studentId: student.id,
        readAt: yesterday,
        authStatus: "autorizado",
        signedBy: student.guardianName,
        signedAt: yesterday,
        observacao: null,
      });
    }
  });

  if (responseBatch.length > 0) {
    await prisma.announcementResponse.createMany({ data: responseBatch });
  }
}

export function renderWhatsappTemplate(
  template: string,
  vars: {
    responsavel: string;
    aluno: string;
    valor: number;
    vencimento: string;
  }
): string {
  const formattedValue = vars.valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
  const [y, m, d] = vars.vencimento.split("-");
  const formattedDate = y && m && d ? `${d}/${m}/${y}` : vars.vencimento;

  return template
    .replace(/\{\{responsavel\}\}/g, vars.responsavel)
    .replace(/\{\{aluno\}\}/g, vars.aluno)
    .replace(/\{\{valor\}\}/g, formattedValue)
    .replace(/\{\{vencimento\}\}/g, formattedDate);
}

const DEFAULT_WHATSAPP_RULES = [
  {
    code: "D-3",
    titulo: "Lembrete Preventivo (3 dias antes)",
    ativo: true,
    diasOffset: -3,
    categoria: "Utilidade",
    template:
      "Olá {{responsavel}}, tudo bem? Passando para lembrar que a mensalidade de {{aluno}} ({{valor}}) vence em {{vencimento}}. Segue o código Pix Copia e Cola para sua comodidade!",
  },
  {
    code: "D0",
    titulo: "Aviso no Dia do Vencimento",
    ativo: true,
    diasOffset: 0,
    categoria: "Utilidade",
    template:
      "Olá {{responsavel}}, hoje ({{vencimento}}) é o vencimento da mensalidade de {{aluno}} no valor de {{valor}}. Você pode quitar em 1 clique usando o Pix abaixo.",
  },
  {
    code: "D+3",
    titulo: "Lembrete Amigável Pós-Vencimento (3 dias)",
    ativo: true,
    diasOffset: 3,
    categoria: "Utilidade",
    template:
      "Olá {{responsavel}}, identificamos que a mensalidade de {{aluno}} ({{valor}}, venc. {{vencimento}}) ainda consta em aberto. Caso já tenha pago, desconsidere! Segue a 2ª via Pix.",
  },
  {
    code: "D+7",
    titulo: "Convite para Acordo / Secretaria (7 dias)",
    ativo: false,
    diasOffset: 7,
    categoria: "Utilidade",
    template:
      "Olá {{responsavel}}, podemos ajudar com alguma condição especial para a mensalidade de {{aluno}} ({{valor}})? Responda por aqui ou fale com nossa secretaria quando puder.",
  },
];

async function createDemoWhatsappData(schoolId: string): Promise<void> {
  for (const r of DEFAULT_WHATSAPP_RULES) {
    await prisma.whatsappRule.upsert({
      where: { schoolId_code: { schoolId, code: r.code } },
      update: {},
      create: {
        schoolId,
        ...r,
      },
    });
  }

  const existingLogs = await prisma.whatsappLog.count({ where: { schoolId } });
  if (existingLogs > 0) return;

  const sampleInvoices = await prisma.invoice.findMany({
    where: { schoolId },
    include: {
      student: {
        select: {
          nome: true,
          guardianName: true,
          guardianPhone: true,
          sameFinancialGuardian: true,
          financialGuardianName: true,
          financialGuardianPhone: true,
        },
      },
    },
    take: 6,
    orderBy: { createdAt: "desc" },
  });

  if (sampleInvoices.length === 0) return;

  const logBatch = sampleInvoices.map((inv, idx) => {
    const recipientName =
      !inv.student.sameFinancialGuardian && inv.student.financialGuardianName
        ? inv.student.financialGuardianName
        : inv.student.guardianName;
    const phone =
      !inv.student.sameFinancialGuardian && inv.student.financialGuardianPhone
        ? inv.student.financialGuardianPhone
        : inv.student.guardianPhone;
    const rule =
      inv.status === "atrasado"
        ? DEFAULT_WHATSAPP_RULES[2]
        : DEFAULT_WHATSAPP_RULES[idx % 2];

    return {
      schoolId,
      invoiceId: inv.id,
      studentName: inv.student.nome,
      recipientName,
      phone,
      ruleCode: rule.code,
      message: renderWhatsappTemplate(rule.template, {
        responsavel: recipientName,
        aluno: inv.student.nome,
        valor: inv.valorFinal,
        vencimento: inv.vencimento,
      }),
      status: idx === 5 ? "entregue" : "lido",
    };
  });

  await prisma.whatsappLog.createMany({ data: logBatch });
}

async function createDemoCalendarAndOccurrences(schoolId: string): Promise<void> {
  const existingEvents = await prisma.calendarEvent.count({ where: { schoolId } });
  if (existingEvents === 0) {
    await prisma.calendarEvent.createMany({
      data: [
        {
          schoolId,
          titulo: "Prazo final de lançamento de notas (2º Bimestre)",
          data: "2026-12-30",
          horario: "Até 18h00",
          tipo: "pedagogico",
          detalhe: "Todos os professores devem concluir o fechamento de notas e médias no portal.",
          publico: "Professores",
          createdBy: "Coordenação Pedagógica",
        },
        {
          schoolId,
          titulo: "Vencimento das Mensalidades — Janeiro/2027",
          data: "2027-01-10",
          horario: "Dia inteiro",
          tipo: "financeiro",
          detalhe: "Lembrete preventivo D-3 enviado automaticamente via régua WhatsApp com Pix.",
          publico: "Responsáveis Financeiros",
          createdBy: "Secretaria Financeira",
        },
        {
          schoolId,
          titulo: "Reunião de Pais e Mestres — Entrega de Boletins",
          data: "2027-01-09",
          horario: "08h30 às 11h30",
          tipo: "reuniao",
          detalhe: "Atendimento presencial com os professores regentes e especialistas no Auditório Principal.",
          publico: "Todas as turmas",
          createdBy: "Direção Pedagógica",
        },
        {
          schoolId,
          titulo: "Passeio Cultural ao Museu Catavento",
          data: "2027-01-14",
          horario: "08h00 às 16h00",
          tipo: "evento",
          detalhe: "Saída em transporte fretado da escola. Necessária assinatura da autorização digital.",
          publico: "Todas as turmas",
          createdBy: "Coordenação Pedagógica",
        },
        {
          schoolId,
          titulo: "Feira de Ciências & Oficina de Robótica",
          data: "2027-01-22",
          horario: "09h00 às 13h00",
          tipo: "evento",
          detalhe: "Exposição aberta às famílias com projetos desenvolvidos pelos alunos do Fund. I, II e Médio.",
          publico: "Todas as turmas",
          createdBy: "Direção Pedagógica",
        },
        {
          schoolId,
          titulo: "Feriado — Aniversário da Cidade",
          data: "2027-01-25",
          horario: "Sem expediente",
          tipo: "feriado",
          detalhe: "Não haverá aulas nem atendimento na secretaria.",
          publico: "Todas as turmas",
          createdBy: "Direção Pedagógica",
        },
      ],
    });
  }

  const existingOccurrences = await prisma.studentOccurrence.count({
    where: { schoolId },
  });
  if (existingOccurrences > 0) return;

  const students = await prisma.student.findMany({
    where: { schoolId, status: "ativo" },
    orderBy: { nome: "asc" },
  });
  if (students.length === 0) return;

  const findStudent = (namePart: string, fallbackIdx: number) =>
    students.find((s) => s.nome.toLowerCase().includes(namePart)) ??
    students[fallbackIdx % students.length];

  const sLucas = findStudent("lucas costa", 0);
  const sGabriel = findStudent("gabriel", 1);
  const sMatheus = findStudent("matheus", 2);
  const sHenrique = findStudent("henrique", 3);
  const sSofia = findStudent("sofia", 4);

  await prisma.studentOccurrence.createMany({
    data: [
      {
        schoolId,
        studentId: sLucas.id,
        classroomId: sLucas.classroomId,
        teacherName: "Profa. Beatriz Lima",
        tipo: "elogio",
        titulo: "Destaque na apresentação de Ciências",
        descricao:
          "Lucas demonstrou excelente organização, liderou o grupo com empatia e explicou o experimento com muita clareza para a turma.",
        data: "2026-12-22",
        visibleToFamily: true,
      },
      {
        schoolId,
        studentId: sGabriel.id,
        classroomId: sGabriel.classroomId,
        teacherName: "Prof. Carlos Eduardo",
        tipo: "recado",
        titulo: "Lembrete de material para aula de Geometria",
        descricao:
          "Trazer régua, transferidor e compasso na próxima aula de Matemática para a atividade prática em dupla.",
        data: "2026-12-23",
        visibleToFamily: true,
      },
      {
        schoolId,
        studentId: sMatheus.id,
        classroomId: sMatheus.classroomId,
        teacherName: "Profa. Helena Duarte",
        tipo: "atencao",
        titulo: "Entrega pendente de redação bimestral",
        descricao:
          "Aluno ainda não entregou a versão final da produção textual do 2º bimestre. Prazo estendido até sexta-feira.",
        data: "2026-12-24",
        visibleToFamily: true,
      },
      {
        schoolId,
        studentId: sHenrique.id,
        classroomId: sHenrique.classroomId,
        teacherName: "Prof. Carlos Eduardo",
        tipo: "elogio",
        titulo: "Classificado para 2ª fase da OBMEP",
        descricao:
          "Parabéns pelo desempenho excepcional no simulado preparatório da Olimpíada de Matemática!",
        data: "2026-12-21",
        visibleToFamily: true,
      },
      {
        schoolId,
        studentId: sSofia.id,
        classroomId: sSofia.classroomId,
        teacherName: "Profa. Camila Rocha",
        tipo: "recado",
        titulo: "Atividade especial de pintura na sexta-feira",
        descricao:
          "Enviar camiseta antiga ou avental na mochila para a oficina de aquarela com a turma.",
        data: "2026-12-25",
        visibleToFamily: true,
      },
    ],
  });
}

export async function seedDemoAcademicData(
  schoolId: string,
  options?: { reset?: boolean }
): Promise<void> {
  const school = await prisma.school.findUnique({ where: { id: schoolId } });
  if (!school) return;

  if (options?.reset) {
    seededSchools.delete(schoolId);
    await prisma.studentOccurrence.deleteMany({ where: { schoolId } });
    await prisma.calendarEvent.deleteMany({ where: { schoolId } });
    await prisma.whatsappLog.deleteMany({ where: { schoolId } });
    await prisma.whatsappRule.deleteMany({ where: { schoolId } });
    await prisma.announcementResponse.deleteMany({
      where: { announcement: { schoolId } },
    });
    await prisma.announcement.deleteMany({ where: { schoolId } });
    await prisma.invoice.deleteMany({ where: { schoolId } });
    await prisma.attendanceRecord.deleteMany({ where: { schoolId } });
    await prisma.gradeRecord.deleteMany({ where: { schoolId } });
    await prisma.student.deleteMany({ where: { schoolId } });
    await prisma.classroom.deleteMany({ where: { schoolId } });
    await prisma.teacher.deleteMany({ where: { schoolId } });
    await createDemoTeachers(schoolId);
    await createDemoAcademicRecords(schoolId, school.anoLetivo);
    await createDemoAttendanceAndGrades(schoolId);
    await createDemoInvoices(schoolId);
    await createDemoAnnouncements(schoolId);
    await createDemoWhatsappData(schoolId);
    await createDemoCalendarAndOccurrences(schoolId);
    return;
  }

  const [
    existingClassrooms,
    existingStudents,
    existingTeachers,
    existingAttendance,
    existingGrades,
    existingInvoices,
    existingAnnouncements,
    existingWhatsappRules,
    existingCalendarEvents,
    existingOccurrences,
  ] = await Promise.all([
    prisma.classroom.count({ where: { schoolId } }),
    prisma.student.count({ where: { schoolId } }),
    prisma.teacher.count({ where: { schoolId } }),
    prisma.attendanceRecord.count({ where: { schoolId } }),
    prisma.gradeRecord.count({ where: { schoolId } }),
    prisma.invoice.count({ where: { schoolId } }),
    prisma.announcement.count({ where: { schoolId } }),
    prisma.whatsappRule.count({ where: { schoolId } }),
    prisma.calendarEvent.count({ where: { schoolId } }),
    prisma.studentOccurrence.count({ where: { schoolId } }),
  ]);

  if (existingTeachers === 0) {
    await createDemoTeachers(schoolId);
  }

  if (existingClassrooms === 0 && existingStudents === 0) {
    await createDemoAcademicRecords(schoolId, school.anoLetivo);
  }

  if (existingAttendance === 0 && existingGrades === 0) {
    await createDemoAttendanceAndGrades(schoolId);
  }

  if (existingInvoices === 0) {
    await createDemoInvoices(schoolId);
  }

  if (existingAnnouncements === 0) {
    await createDemoAnnouncements(schoolId);
  }

  if (existingWhatsappRules === 0) {
    await createDemoWhatsappData(schoolId);
  }

  if (existingCalendarEvents === 0 || existingOccurrences === 0) {
    await createDemoCalendarAndOccurrences(schoolId);
  }

  // Ensure demo multi-child family (Fernanda Costa: Lucas Costa + Lara Costa) exists in existing DBs
  const hasLucas = await prisma.student.findFirst({
    where: { schoolId, nome: "Lucas Costa", guardianName: "Fernanda Costa" },
    select: { id: true },
  });
  if (hasLucas) {
    const hasLara = await prisma.student.findFirst({
      where: { schoolId, nome: "Lara Costa", guardianName: "Fernanda Costa" },
      select: { id: true },
    });
    if (!hasLara) {
      const targetClassroom =
        (await prisma.classroom.findFirst({
          where: { schoolId, nome: { contains: "3º" } },
          select: { id: true, etapa: true },
        })) ??
        (await prisma.classroom.findFirst({
          where: { schoolId },
          select: { id: true, etapa: true },
        }));

      const matriculaCandidate = `${school.anoLetivo}-0015`;
      const dupMat = await prisma.student.findUnique({
        where: { schoolId_matricula: { schoolId, matricula: matriculaCandidate } },
        select: { id: true },
      });

      const lara = await prisma.student.create({
        data: {
          schoolId,
          classroomId: targetClassroom?.id ?? null,
          matricula: dupMat ? `${school.anoLetivo}-0099` : matriculaCandidate,
          nome: "Lara Costa",
          dataNascimento: "2018-06-22",
          status: "ativo",
          observacoes: "Irmã de Lucas Costa (5º Ano A) — desconto família aplicado",
          guardianName: "Fernanda Costa",
          guardianRelation: "Mãe",
          guardianPhone: "(11) 99432-7765",
          guardianEmail: "fernanda.costa@email.com",
          sameFinancialGuardian: true,
        },
      });

      if (targetClassroom) {
        const recentDates = getRecentSchoolDates(3);
        await prisma.attendanceRecord.createMany({
          data: recentDates.map((date) => ({
            schoolId,
            classroomId: targetClassroom.id,
            studentId: lara.id,
            date,
            disciplina: "Geral",
            status: "presente",
            observacao: null,
          })),
        });
        await prisma.gradeRecord.createMany({
          data: [
            {
              schoolId,
              classroomId: targetClassroom.id,
              studentId: lara.id,
              bimestre: "1º Bimestre",
              disciplina: "Geral",
              nota1: 8.8,
              nota2: 9.2,
              recuperacao: null,
              media: 9.0,
              observacao: "Excelente desempenho em leitura",
            },
            {
              schoolId,
              classroomId: targetClassroom.id,
              studentId: lara.id,
              bimestre: "2º Bimestre",
              disciplina: "Geral",
              nota1: 8.5,
              nota2: 9.0,
              recuperacao: null,
              media: 8.8,
              observacao: null,
            },
          ],
        });
      }

      const baseVal = getDefaultTuitionByStage(targetClassroom?.etapa);
      const desconto = 70;
      const valorFinal = Math.max(0, baseVal - desconto);
      await prisma.invoice.createMany({
        data: [
          {
            schoolId,
            studentId: lara.id,
            competencia: "2026-11",
            descricao: "Mensalidade Novembro/2026",
            valor: baseVal,
            desconto,
            valorFinal,
            vencimento: "2026-11-10",
            status: "pago",
            formaPagamento: "pix",
            pagoEm: "2026-11-06",
            pixCopiaECola: generatePixPayload({
              schoolName: school.nome,
              valorFinal,
              competencia: "2026-11",
              txid: "IRM202611LARA",
            }),
            observacao: "Desconto família (2º filho) aplicado",
          },
          {
            schoolId,
            studentId: lara.id,
            competencia: "2026-12",
            descricao: "Mensalidade Dezembro/2026",
            valor: baseVal,
            desconto,
            valorFinal,
            vencimento: "2026-12-28",
            status: "pendente",
            formaPagamento: null,
            pagoEm: null,
            pixCopiaECola: generatePixPayload({
              schoolName: school.nome,
              valorFinal,
              competencia: "2026-12",
              txid: "IRM202612LARA",
            }),
            observacao: "Desconto família (2º filho) aplicado",
          },
        ],
      });

      await prisma.studentOccurrence.create({
        data: {
          schoolId,
          studentId: lara.id,
          classroomId: targetClassroom?.id ?? null,
          teacherName: "Profa. Juliana Mendes",
          tipo: "elogio",
          titulo: "Participação exemplar na roda de leitura",
          descricao:
            "Lara leu o texto em voz alta com ótima fluência e ajudou os colegas durante a atividade em grupo.",
          data: "2026-12-24",
          visibleToFamily: true,
        },
      });

      await syncSchoolActiveStudentsCount(schoolId);
    }
  }
}

export async function ensureSeedAcademicData(_schoolId: string): Promise<void> {
  // Auto-seeding demo data on empty schools is disabled so real schools start clean.
  // Demo scenarios can still be explicitly loaded via POST /api/schools/[id]/seed-demo (non-production).
  return;
}

/**
 * Returns today's date in YYYY-MM-DD (America/Sao_Paulo timezone).
 */
export function getTodayBrazilIso(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/**
 * Difference in whole calendar days: (toIso - fromIso).
 * Positive when toIso is after fromIso (e.g. today > vencimento => days overdue).
 */
export function diffDaysIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

/**
 * Automatically marks pending invoices whose due date has passed as "atrasado".
 */
export async function syncOverdueInvoices(schoolId: string): Promise<number> {
  const todayIso = getTodayBrazilIso();
  const res = await prisma.invoice.updateMany({
    where: {
      schoolId,
      status: "pendente",
      vencimento: { lt: todayIso },
    },
    data: { status: "atrasado" },
  });
  return res.count;
}

/**
 * Computes late fee (2% multa) + daily interest (1%/month = 0.0333%/day) for overdue invoices.
 */
export function calculateOverdueCharges(
  valorFinal: number,
  vencimento: string,
  status: string,
  todayIso: string = getTodayBrazilIso()
): {
  daysOverdue: number;
  multa: number;
  juros: number;
  valorAtualizado: number;
} {
  if (status === "pago" || status === "cancelado") {
    return { daysOverdue: 0, multa: 0, juros: 0, valorAtualizado: valorFinal };
  }
  const daysOverdue = Math.max(0, diffDaysIso(vencimento, todayIso));
  if (daysOverdue === 0) {
    return { daysOverdue: 0, multa: 0, juros: 0, valorAtualizado: valorFinal };
  }
  const multa = Math.round(valorFinal * 0.02 * 100) / 100;
  const juros = Math.round(valorFinal * (0.01 / 30) * daysOverdue * 100) / 100;
  const valorAtualizado = Math.round((valorFinal + multa + juros) * 100) / 100;
  return { daysOverdue, multa, juros, valorAtualizado };
}

/**
 * Computes exact D-N / D0 / D+N offset label and matching template rule code.
 */
export function computeWhatsappDueRule(
  vencimento: string,
  todayIso: string = getTodayBrazilIso()
): { displayCode: string; templateCode: string; diffDays: number } {
  const diffDays = diffDaysIso(vencimento, todayIso);
  if (diffDays > 0) {
    return {
      displayCode: `D+${diffDays}`,
      templateCode: diffDays >= 7 ? "D+7" : "D+3",
      diffDays,
    };
  }
  if (diffDays === 0) {
    return { displayCode: "D0", templateCode: "D0", diffDays: 0 };
  }
  return {
    displayCode: `D${diffDays}`,
    templateCode: "D-3",
    diffDays,
  };
}
