"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Edit3,
  GraduationCap,
  Layers,
  Lock,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import {
  GeneratedCredentialsModal,
  GeneratedCredentialsPayload,
} from "@/components/auth/GeneratedCredentialsModal";
import { StudentReportCardModal } from "@/components/modules/StudentReportCardModal";
import { StudentCsvImportModal } from "@/components/modules/StudentCsvImportModal";
import { StudentDeclarationsModal } from "@/components/modules/StudentDeclarationsModal";
import { formatCpfBR, formatPhoneBR, isValidPhoneBR } from "@/lib/masks";
import {
  ClassroomRecord,
  DEFAULT_BNCC_SUBJECTS,
  EDUCATION_STAGES,
  EducationStage,
  getDefaultTeachingModel,
  GUARDIAN_RELATIONS,
  StudentRecord,
  StudentStatus,
  SubjectAssignment,
  TeacherRecord,
  TeachingModel,
  TURNO_OPTIONS,
} from "@/lib/academic";

type ActiveTab = "turmas" | "alunos";

interface ClassroomFormState {
  nome: string;
  etapa: EducationStage;
  serie: string;
  turno: string;
  capacidade: number;
  teachingModel: TeachingModel;
  regentTeacherName: string;
  subjectAssignments: SubjectAssignment[];
}

interface StudentFormState {
  nome: string;
  matricula: string;
  dataNascimento: string;
  classroomId: string;
  status: StudentStatus;
  observacoes: string;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianEmail: string;
  sameFinancialGuardian: boolean;
  financialGuardianName: string;
  financialGuardianCpf: string;
  financialGuardianPhone: string;
}

const EMPTY_CLASSROOM_FORM: ClassroomFormState = {
  nome: "",
  etapa: "fund1",
  serie: "1º Ano",
  turno: "Manhã",
  capacidade: 25,
  teachingModel: "polivalente",
  regentTeacherName: "",
  subjectAssignments: [],
};

const EMPTY_STUDENT_FORM: StudentFormState = {
  nome: "",
  matricula: "",
  dataNascimento: "",
  classroomId: "",
  status: "ativo",
  observacoes: "",
  guardianName: "",
  guardianRelation: "Mãe",
  guardianPhone: "",
  guardianEmail: "",
  sameFinancialGuardian: true,
  financialGuardianName: "",
  financialGuardianCpf: "",
  financialGuardianPhone: "",
};

const STAGE_BADGE_COLORS: Record<EducationStage, string> = {
  infantil: "bg-pink-50 text-pink-700 border-pink-200",
  fund1: "bg-emerald-50 text-emerald-700 border-emerald-200",
  fund2: "bg-indigo-50 text-indigo-700 border-indigo-200",
  medio: "bg-amber-50 text-amber-800 border-amber-200",
};

const STATUS_STYLES: Record<StudentStatus, { label: string; classes: string }> = {
  ativo: {
    label: "Ativo",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  inativo: {
    label: "Inativo",
    classes: "bg-slate-100 text-slate-700 border-slate-300",
  },
  transferido: {
    label: "Transferido",
    classes: "bg-amber-50 text-amber-800 border-amber-200",
  },
};

export function AcademicModule() {
  const { user, activeSchool, showToast, refreshSchools } = useRole();

  const [activeTab, setActiveTab] = useState<ActiveTab>("turmas");
  const [classrooms, setClassrooms] = useState<ClassroomRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  // Filters
  const [stageFilter, setStageFilter] = useState<EducationStage | "todas">("todas");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [classroomFilter, setClassroomFilter] = useState<string>("todas");
  const [statusFilter, setStatusFilter] = useState<StudentStatus | "todos">("todos");

  // Classroom Modal
  const [classroomModalOpen, setClassroomModalOpen] = useState(false);
  const [editingClassroomId, setEditingClassroomId] = useState<string | null>(null);
  const [classroomForm, setClassroomForm] =
    useState<ClassroomFormState>(EMPTY_CLASSROOM_FORM);

  // Student Modal
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [generatedCreds, setGeneratedCreds] =
    useState<GeneratedCredentialsPayload | null>(null);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState<StudentFormState>(EMPTY_STUDENT_FORM);
  const [reportCardStudentId, setReportCardStudentId] = useState<string | null>(null);
  const [declarationStudent, setDeclarationStudent] = useState<StudentRecord | null>(null);
  const [csvImportOpen, setCsvImportOpen] = useState<boolean>(false);

  const loadAcademicData = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback") return;
    setLoading(true);
    try {
      const [cRes, sRes, tRes] = await Promise.all([
        fetch(`/api/schools/${activeSchool.id}/classrooms`, { cache: "no-store" }),
        fetch(`/api/schools/${activeSchool.id}/students`, { cache: "no-store" }),
        fetch(`/api/schools/${activeSchool.id}/teachers`, { cache: "no-store" }),
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        setClassrooms(cData.classrooms ?? []);
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        setStudents(sData.students ?? []);
      }
      if (tRes.ok) {
        const tData = await tRes.json();
        setTeachers(tData.teachers ?? []);
      }
    } catch (err) {
      console.error("Failed to load academic data:", err);
      showToast("Erro ao carregar dados acadêmicos", "Tente atualizar a página.");
    } finally {
      setLoading(false);
    }
  }, [activeSchool.id, showToast]);

  useEffect(() => {
    setStageFilter("todas");
    setClassroomFilter("todas");
    setStatusFilter("todos");
    setSearchQuery("");
    loadAcademicData();
  }, [loadAcademicData]);

  // Derived metrics
  const activeStudentsCount = useMemo(
    () => students.filter((s) => s.status === "ativo").length,
    [students]
  );
  const polivalenteCount = useMemo(
    () => classrooms.filter((c) => c.teachingModel === "polivalente").length,
    [classrooms]
  );
  const disciplinasCount = useMemo(
    () => classrooms.filter((c) => c.teachingModel === "disciplinas").length,
    [classrooms]
  );
  const totalCapacity = useMemo(
    () => classrooms.reduce((acc, c) => acc + c.capacidade, 0),
    [classrooms]
  );
  const occupancyPct =
    totalCapacity > 0 ? Math.round((activeStudentsCount / totalCapacity) * 100) : 0;
  const studentsWithoutClassroom = useMemo(
    () => students.filter((s) => s.status === "ativo" && !s.classroomId).length,
    [students]
  );

  const limitUsagePct =
    activeSchool.studentLimit > 0
      ? Math.min(100, Math.round((activeStudentsCount / activeSchool.studentLimit) * 100))
      : 0;
  const isAtOrOverLimit = activeStudentsCount >= activeSchool.studentLimit;

  const filteredClassrooms = useMemo(() => {
    if (stageFilter === "todas") return classrooms;
    return classrooms.filter((c) => c.etapa === stageFilter);
  }, [classrooms, stageFilter]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (statusFilter !== "todos" && s.status !== statusFilter) return false;
      if (classroomFilter === "sem_turma" && s.classroomId !== null) return false;
      if (
        classroomFilter !== "todas" &&
        classroomFilter !== "sem_turma" &&
        s.classroomId !== classroomFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.nome.toLowerCase().includes(q) ||
        s.matricula.toLowerCase().includes(q) ||
        s.guardianName.toLowerCase().includes(q) ||
        (s.classroom?.nome.toLowerCase().includes(q) ?? false)
      );
    });
  }, [students, statusFilter, classroomFilter, searchQuery]);

  // Classroom Modal Handlers
  const openNewClassroomModal = () => {
    setEditingClassroomId(null);
    setClassroomForm({ ...EMPTY_CLASSROOM_FORM });
    setClassroomModalOpen(true);
  };

  const openEditClassroomModal = (c: ClassroomRecord) => {
    setEditingClassroomId(c.id);
    setClassroomForm({
      nome: c.nome,
      etapa: c.etapa,
      serie: c.serie,
      turno: c.turno,
      capacidade: c.capacidade,
      teachingModel: c.teachingModel,
      regentTeacherName: c.regentTeacherName ?? "",
      subjectAssignments: c.subjectAssignments.map((a) => ({ ...a })),
    });
    setClassroomModalOpen(true);
  };

  const handleStageChange = (nextStage: EducationStage) => {
    const stageMeta = EDUCATION_STAGES.find((s) => s.id === nextStage);
    const nextModel = getDefaultTeachingModel(nextStage);
    const nextSerie = stageMeta?.series[0] ?? "";
    setClassroomForm((prev) => ({
      ...prev,
      etapa: nextStage,
      serie: stageMeta?.series.includes(prev.serie) ? prev.serie : nextSerie,
      teachingModel: nextModel,
      subjectAssignments:
        nextModel === "disciplinas" && prev.subjectAssignments.length === 0
          ? DEFAULT_BNCC_SUBJECTS.slice(0, 5).map((d) => ({
              disciplina: d,
              professor: "",
            }))
          : prev.subjectAssignments,
    }));
  };

  const handleTeachingModelChange = (nextModel: TeachingModel) => {
    setClassroomForm((prev) => ({
      ...prev,
      teachingModel: nextModel,
      subjectAssignments:
        nextModel === "disciplinas" && prev.subjectAssignments.length === 0
          ? DEFAULT_BNCC_SUBJECTS.slice(0, 5).map((d) => ({
              disciplina: d,
              professor: "",
            }))
          : prev.subjectAssignments,
    }));
  };

  const addSubjectRow = () => {
    setClassroomForm((prev) => ({
      ...prev,
      subjectAssignments: [
        ...prev.subjectAssignments,
        { disciplina: "", professor: "" },
      ],
    }));
  };

  const fillBnccSubjects = () => {
    setClassroomForm((prev) => {
      const existing = new Set(
        prev.subjectAssignments.map((s) => s.disciplina.toLowerCase())
      );
      const additions = DEFAULT_BNCC_SUBJECTS.filter(
        (d) => !existing.has(d.toLowerCase())
      ).map((d) => ({ disciplina: d, professor: "" }));
      return {
        ...prev,
        subjectAssignments: [...prev.subjectAssignments, ...additions],
      };
    });
  };

  const updateSubjectRow = (
    idx: number,
    field: "disciplina" | "professor",
    value: string
  ) => {
    setClassroomForm((prev) => ({
      ...prev,
      subjectAssignments: prev.subjectAssignments.map((row, i) =>
        i === idx ? { ...row, [field]: value } : row
      ),
    }));
  };

  const removeSubjectRow = (idx: number) => {
    setClassroomForm((prev) => ({
      ...prev,
      subjectAssignments: prev.subjectAssignments.filter((_, i) => i !== idx),
    }));
  };

  const saveClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classroomForm.nome.trim() || !classroomForm.serie.trim()) {
      showToast("Campos obrigatórios", "Informe o nome da turma e a série.");
      return;
    }
    setSaving(true);
    try {
      const url = editingClassroomId
        ? `/api/schools/${activeSchool.id}/classrooms/${editingClassroomId}`
        : `/api/schools/${activeSchool.id}/classrooms`;
      const method = editingClassroomId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: classroomForm.nome.trim(),
          etapa: classroomForm.etapa,
          serie: classroomForm.serie.trim(),
          turno: classroomForm.turno,
          capacidade: Number(classroomForm.capacidade) || 25,
          teachingModel: classroomForm.teachingModel,
          regentTeacherName:
            classroomForm.teachingModel === "polivalente"
              ? classroomForm.regentTeacherName.trim()
              : null,
          subjectAssignments:
            classroomForm.teachingModel === "disciplinas"
              ? classroomForm.subjectAssignments.filter((s) => s.disciplina.trim())
              : [],
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        showToast("Erro ao salvar turma", data.error ?? "Tente novamente.");
        return;
      }

      showToast(
        editingClassroomId ? "Turma atualizada" : "Turma criada",
        `${data.classroom.nome} (${
          data.classroom.teachingModel === "polivalente"
            ? "1 professor regente"
            : `${data.classroom.subjectAssignments.length} disciplinas`
        })`
      );
      setClassroomModalOpen(false);
      await loadAcademicData();
    } finally {
      setSaving(false);
    }
  };

  const deleteClassroom = async (c: ClassroomRecord) => {
    if (
      !window.confirm(
        `Excluir a turma "${c.nome}"? Os alunos vinculados ficarão "Sem turma", mas não serão apagados.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/classrooms/${c.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast("Erro ao excluir turma", data.error ?? "Tente novamente.");
        return;
      }
      showToast("Turma excluída", `${c.nome} foi removida.`);
      await loadAcademicData();
    } finally {
      setSaving(false);
    }
  };

  // Student Modal Handlers
  const openNewStudentModal = (presetClassroomId?: string) => {
    setEditingStudentId(null);
    setStudentForm({
      ...EMPTY_STUDENT_FORM,
      classroomId: presetClassroomId ?? "",
    });
    setStudentModalOpen(true);
  };

  const openEditStudentModal = (s: StudentRecord) => {
    setEditingStudentId(s.id);
    setStudentForm({
      nome: s.nome,
      matricula: s.matricula,
      dataNascimento: s.dataNascimento ?? "",
      classroomId: s.classroomId ?? "",
      status: s.status,
      observacoes: s.observacoes ?? "",
      guardianName: s.guardianName,
      guardianRelation: s.guardianRelation,
      guardianPhone: formatPhoneBR(s.guardianPhone),
      guardianEmail: s.guardianEmail ?? "",
      sameFinancialGuardian: s.sameFinancialGuardian,
      financialGuardianName: s.financialGuardianName ?? "",
      financialGuardianCpf: s.financialGuardianCpf
        ? formatCpfBR(s.financialGuardianCpf)
        : "",
      financialGuardianPhone: s.financialGuardianPhone
        ? formatPhoneBR(s.financialGuardianPhone)
        : "",
    });
    setStudentModalOpen(true);
  };

  const saveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !studentForm.nome.trim() ||
      !studentForm.guardianName.trim() ||
      !studentForm.guardianPhone.trim()
    ) {
      showToast(
        "Campos obrigatórios",
        "Preencha nome do aluno, nome e WhatsApp do responsável."
      );
      return;
    }
    if (!studentForm.classroomId) {
      showToast(
        "Turma obrigatória",
        "Selecione a turma em que o aluno será matriculado."
      );
      return;
    }
    if (!studentForm.dataNascimento.trim()) {
      showToast(
        "Data de nascimento obrigatória",
        "Informe a data de nascimento do aluno para evitar erros de turma."
      );
      return;
    }
    const birthYear = Number(studentForm.dataNascimento.split("-")[0]);
    const currentYear = new Date().getFullYear();
    const todayStr = new Date().toISOString().slice(0, 10);
    if (studentForm.dataNascimento > todayStr || !birthYear || birthYear < 1920) {
      showToast(
        "Data de nascimento inválida",
        "Informe uma data de nascimento válida (não pode ser futura)."
      );
      return;
    }
    const approxAge = currentYear - birthYear;
    const selectedRoom = classrooms.find((c) => c.id === studentForm.classroomId);
    if (selectedRoom?.etapa === "infantil" && approxAge > 7) {
      showToast(
        "Idade incompatível com Educação Infantil",
        `O ano informado (${birthYear}, ~${approxAge} anos) não corresponde à turma "${selectedRoom.nome}". Verifique a data de nascimento ou a turma.`
      );
      return;
    }
    if (selectedRoom?.etapa === "fund1" && (approxAge < 5 || approxAge > 14)) {
      showToast(
        "Idade incompatível com Fundamental I",
        `O ano informado (${birthYear}, ~${approxAge} anos) parece incompatível com "${selectedRoom.nome}". Verifique a data ou a turma.`
      );
      return;
    }
    if (!isValidPhoneBR(studentForm.guardianPhone)) {
      showToast(
        "Telefone inválido",
        "Informe o WhatsApp do responsável com DDD (10 ou 11 dígitos)."
      );
      return;
    }
    if (
      !studentForm.sameFinancialGuardian &&
      studentForm.financialGuardianPhone.trim() &&
      !isValidPhoneBR(studentForm.financialGuardianPhone)
    ) {
      showToast(
        "Telefone financeiro inválido",
        "Informe o WhatsApp financeiro com DDD (10 ou 11 dígitos)."
      );
      return;
    }

    setSaving(true);
    try {
      const url = editingStudentId
        ? `/api/schools/${activeSchool.id}/students/${editingStudentId}`
        : `/api/schools/${activeSchool.id}/students`;
      const method = editingStudentId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...studentForm,
          classroomId: studentForm.classroomId || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        showToast("Não foi possível salvar aluno", data.error ?? "Tente novamente.");
        return;
      }

      if (data.limitWarning) {
        showToast(
          "Aluno salvo (acima do limite do plano)",
          `${activeSchool.nome} está com ${data.activeStudentsCount}/${activeSchool.studentLimit} alunos ativos.`
        );
      } else {
        showToast(
          editingStudentId ? "Ficha do aluno atualizada" : "Aluno matriculado",
          `${data.student.nome} • Matrícula ${data.student.matricula}`
        );
      }

      setStudentModalOpen(false);
      if (!editingStudentId && data.generatedCredentials) {
        setGeneratedCreds({
          title: "Login do Responsável Gerado",
          recipientName: data.student.guardianName,
          email: data.generatedCredentials.email,
          temporaryPassword: data.generatedCredentials.temporaryPassword,
          alreadyExisted: data.generatedCredentials.alreadyExisted,
          schoolName: activeSchool.nome,
        });
      }
      await Promise.all([loadAcademicData(), refreshSchools()]);
    } finally {
      setSaving(false);
    }
  };

  const deleteStudent = async (s: StudentRecord) => {
    if (!window.confirm(`Remover o cadastro de "${s.nome}" (${s.matricula})?`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/students/${s.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast("Erro ao remover aluno", data.error ?? "Tente novamente.");
        return;
      }
      showToast("Aluno removido", `${s.nome} foi excluído do cadastro.`);
      await Promise.all([loadAcademicData(), refreshSchools()]);
    } finally {
      setSaving(false);
    }
  };

  const currentStageMeta =
    EDUCATION_STAGES.find((s) => s.id === classroomForm.etapa) ??
    EDUCATION_STAGES[1];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 border border-indigo-200">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>Secretaria Acadêmica • {activeSchool.nome}</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-950 mt-2">
            Alunos, Turmas & Responsáveis
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Turmas até o 5º ano operam com <strong>1 professor regente</strong>; a partir do 6º ano, com{" "}
            <strong>múltiplos professores por disciplina</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={openNewClassroomModal}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-800 border border-slate-300 hover:bg-slate-50 shadow-2xs transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4 text-indigo-600" />
            <span>Nova Turma</span>
          </button>
          <button
            onClick={() => setCsvImportOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-100 shadow-2xs transition-colors cursor-pointer"
          >
            <Users className="h-4 w-4" />
            <span>Importar CSV</span>
          </button>
          <button
            onClick={() => openNewStudentModal()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 shadow-sm transition-colors cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            <span>Matricular Aluno</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Alunos Ativos vs Limite */}
        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Alunos Ativos / Plano
            </p>
            {isAtOrOverLimit || limitUsagePct >= 85 ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                  activeSchool.limitPolicy === "block"
                    ? "bg-rose-50 text-rose-700 border-rose-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {activeSchool.limitPolicy === "block" ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : (
                  <AlertTriangle className="h-2.5 w-2.5" />
                )}
                {activeSchool.limitPolicy === "block" ? "Bloqueio" : "Alerta"}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
                Dentro do plano
              </span>
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-950">
              {activeStudentsCount}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              de {activeSchool.studentLimit} permitidos
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                isAtOrOverLimit
                  ? "bg-rose-600"
                  : limitUsagePct >= 85
                  ? "bg-amber-500"
                  : "bg-indigo-600"
              }`}
              style={{ width: `${limitUsagePct}%` }}
            />
          </div>
        </div>

        {/* KPI 2: Turmas & Modelo Docente */}
        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Turmas ({activeSchool.anoLetivo})
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-950">
              {classrooms.length}
            </span>
            <span className="text-xs font-semibold text-slate-500">cadastradas</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span className="rounded-md bg-emerald-50 text-emerald-700 px-2 py-0.5 border border-emerald-200">
              {polivalenteCount} regente único
            </span>
            <span className="rounded-md bg-indigo-50 text-indigo-700 px-2 py-0.5 border border-indigo-200">
              {disciplinasCount} p/ disciplina
            </span>
          </div>
        </div>

        {/* KPI 3: Ocupação */}
        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Ocupação das Turmas
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-950">
              {occupancyPct}%
            </span>
            <span className="text-xs font-semibold text-slate-500">
              ({activeStudentsCount}/{totalCapacity} vagas)
            </span>
          </div>
          <p className="text-[11px] font-medium text-slate-600 mt-2">
            {Math.max(0, totalCapacity - activeStudentsCount)} vagas disponíveis nas turmas
          </p>
        </div>

        {/* KPI 4: Pendências */}
        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Atenção na Secretaria
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-950">
              {studentsWithoutClassroom}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              ativos sem turma
            </span>
          </div>
          <p className="text-[11px] font-medium text-slate-600 mt-2">
            {students.length - activeStudentsCount} inativos ou transferidos no histórico
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 pb-3">
        <div className="inline-flex rounded-xl bg-slate-200/80 p-1 border border-slate-300/80">
          <button
            onClick={() => setActiveTab("turmas")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
              activeTab === "turmas"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-700 hover:text-slate-950"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Turmas ({classrooms.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("alunos")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
              activeTab === "alunos"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-700 hover:text-slate-950"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Alunos & Responsáveis ({students.length})</span>
          </button>
        </div>

        {activeTab === "turmas" && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setStageFilter("todas")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                stageFilter === "todas"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              Todas
            </button>
            {EDUCATION_STAGES.map((st) => (
              <button
                key={st.id}
                onClick={() => setStageFilter(st.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                  stageFilter === st.id
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
              >
                {st.shortLabel}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Loading state */}
      {loading ? (
        <div className="rounded-2xl bg-white border border-slate-300/80 p-10 text-center text-sm font-semibold text-slate-600">
          Carregando turmas e alunos de {activeSchool.nome}...
        </div>
      ) : activeTab === "turmas" ? (
        /* ==================== TURMAS TAB ==================== */
        filteredClassrooms.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-300/80 p-10 text-center space-y-3">
            <p className="text-base font-bold text-slate-900">
              Nenhuma turma encontrada neste filtro
            </p>
            <p className="text-sm text-slate-600">
              Crie a primeira turma selecionando a etapa (Infantil, 1º–5º ano com 1 professor ou 6º+ com vários professores).
            </p>
            <button
              onClick={openNewClassroomModal}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Criar Turma</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredClassrooms.map((c) => {
              const stageInfo = EDUCATION_STAGES.find((s) => s.id === c.etapa);
              const pct =
                c.capacidade > 0
                  ? Math.min(100, Math.round((c.activeStudentsCount / c.capacidade) * 100))
                  : 0;
              const isPolivalente = c.teachingModel === "polivalente";

              return (
                <div
                  key={c.id}
                  className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs flex flex-col justify-between gap-4 hover:border-indigo-300 transition-colors"
                >
                  <div className="space-y-3">
                    {/* Top badges */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold border ${STAGE_BADGE_COLORS[c.etapa]}`}
                          >
                            {stageInfo?.shortLabel ?? c.etapa}
                          </span>
                          <span className="rounded-md bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 text-[10px] font-bold">
                            {c.turno}
                          </span>
                        </div>
                        <h3 className="text-lg font-extrabold text-slate-950 mt-1.5">
                          {c.nome}
                        </h3>
                        <p className="text-xs font-medium text-slate-600">
                          {c.serie} • Ano letivo {c.anoLetivo}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditClassroomModal(c)}
                          title="Editar turma"
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-indigo-700 cursor-pointer"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => deleteClassroom(c)}
                          title="Excluir turma"
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Teaching Model Block */}
                    <div
                      className={`rounded-xl p-3 border ${
                        isPolivalente
                          ? "bg-emerald-50/70 border-emerald-200"
                          : "bg-indigo-50/70 border-indigo-200"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        {isPolivalente ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                            <span className="text-emerald-900">
                              Professor Regente Único (Polivalente)
                            </span>
                          </>
                        ) : (
                          <>
                            <BookOpen className="h-3.5 w-3.5 text-indigo-700 shrink-0" />
                            <span className="text-indigo-950">
                              Múltiplos Professores ({c.subjectAssignments.length}{" "}
                              {c.subjectAssignments.length === 1
                                ? "disciplina"
                                : "disciplinas"}
                              )
                            </span>
                          </>
                        )}
                      </div>

                      {isPolivalente ? (
                        <p className="text-xs font-semibold text-emerald-800 mt-1">
                          {c.regentTeacherName || "Professor regente ainda não definido"}
                        </p>
                      ) : c.subjectAssignments.length === 0 ? (
                        <p className="text-xs text-indigo-800 mt-1">
                          Clique em editar para adicionar disciplinas e professores.
                        </p>
                      ) : (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {c.subjectAssignments.slice(0, 4).map((subj, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center rounded-md bg-white/90 border border-indigo-200 px-2 py-0.5 text-[10px] font-semibold text-slate-800"
                              title={
                                subj.professor
                                  ? `${subj.disciplina} — ${subj.professor}`
                                  : subj.disciplina
                              }
                            >
                              {subj.disciplina}
                              {subj.professor ? ` • ${subj.professor.split(" ").slice(0, 2).join(" ")}` : ""}
                            </span>
                          ))}
                          {c.subjectAssignments.length > 4 && (
                            <span className="inline-flex items-center rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                              +{c.subjectAssignments.length - 4}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Occupancy */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                        <span>Alunos ativos</span>
                        <span>
                          {c.activeStudentsCount} / {c.capacidade} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 95
                              ? "bg-rose-500"
                              : pct >= 75
                              ? "bg-amber-500"
                              : "bg-indigo-600"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                    <button
                      onClick={() => {
                        setClassroomFilter(c.id);
                        setActiveTab("alunos");
                      }}
                      className="text-xs font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                    >
                      Ver alunos da turma →
                    </button>
                    <button
                      onClick={() => openNewStudentModal(c.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 transition-colors cursor-pointer"
                    >
                      <UserPlus className="h-3 w-3" />
                      <span>Matricular</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* ==================== ALUNOS TAB ==================== */
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por aluno, matrícula, responsável ou turma..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <select
              value={classroomFilter}
              onChange={(e) => setClassroomFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
            >
              <option value="todas">Todas as turmas</option>
              <option value="sem_turma">Sem turma atribuída</option>
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome} ({c.turno})
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as StudentStatus | "todos")
              }
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
            >
              <option value="todos">Todos os status</option>
              <option value="ativo">Somente Ativos</option>
              <option value="inativo">Inativos</option>
              <option value="transferido">Transferidos</option>
            </select>
          </div>

          {/* Students List */}
          <div className="rounded-2xl bg-white border border-slate-300/80 shadow-2xs overflow-hidden">
            {filteredStudents.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-900">
                  Nenhum aluno encontrado
                </p>
                <p className="text-xs text-slate-600">
                  Ajuste os filtros ou clique em &quot;Matricular Aluno&quot; para adicionar um novo cadastro.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      <th className="py-3 px-4">Aluno / Matrícula</th>
                      <th className="py-3 px-4">Turma</th>
                      <th className="py-3 px-4">Responsável Pedagógico</th>
                      <th className="py-3 px-4">Responsável Financeiro</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredStudents.map((s) => {
                      const stStyle = STATUS_STYLES[s.status];
                      return (
                        <tr
                          key={s.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-950">{s.nome}</p>
                            <p className="text-xs font-medium text-slate-500">
                              Mat. {s.matricula}
                              {s.dataNascimento ? ` • Nasc. ${s.dataNascimento}` : ""}
                            </p>
                            {s.observacoes && (
                              <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5 mt-1 inline-block">
                                {s.observacoes}
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            {s.classroom ? (
                              <div>
                                <p className="font-bold text-slate-900">
                                  {s.classroom.nome}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span className="text-[11px] font-medium text-slate-600">
                                    {s.classroom.turno}
                                  </span>
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold border ${
                                      s.classroom.teachingModel === "polivalente"
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : "bg-indigo-50 text-indigo-700 border-indigo-200"
                                    }`}
                                  >
                                    {s.classroom.teachingModel === "polivalente"
                                      ? "1 prof."
                                      : "Vários profs."}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <span className="rounded-md bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 text-xs font-bold">
                                Sem turma
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-900">
                              {s.guardianName}{" "}
                              <span className="text-xs font-normal text-slate-500">
                                ({s.guardianRelation})
                              </span>
                            </p>
                            <p className="text-xs text-slate-600 flex items-center gap-1 mt-0.5">
                              <Phone className="h-3 w-3 text-emerald-600" />
                              {s.guardianPhone}
                            </p>
                          </td>

                          <td className="py-3.5 px-4">
                            {s.sameFinancialGuardian ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                Mesmo do pedagógico
                              </span>
                            ) : (
                              <div>
                                <p className="text-xs font-bold text-slate-900 flex items-center gap-1">
                                  <Wallet className="h-3 w-3 text-indigo-600" />
                                  {s.financialGuardianName || "Não informado"}
                                </p>
                                <p className="text-[11px] text-slate-600">
                                  {s.financialGuardianCpf
                                    ? `CPF ${s.financialGuardianCpf}`
                                    : ""}
                                  {s.financialGuardianPhone
                                    ? ` • ${s.financialGuardianPhone}`
                                    : ""}
                                </p>
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold border ${stStyle.classes}`}
                            >
                              {stStyle.label}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => setReportCardStudentId(s.id)}
                                title="Ver boletim e frequência"
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 cursor-pointer"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                                <span>Boletim</span>
                              </button>
                              <button
                                onClick={() => setDeclarationStudent(s)}
                                title="Emitir Declaração de Matrícula ou Frequência (PDF)"
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 cursor-pointer"
                              >
                                <span>Declaração</span>
                              </button>
                              <button
                                onClick={() => openEditStudentModal(s)}
                                title="Editar aluno"
                                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-indigo-700 cursor-pointer"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => deleteStudent(s)}
                                title="Excluir aluno"
                                className="rounded-lg p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL: NOVA / EDITAR TURMA ==================== */}
      {classroomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div>
                <h2 className="text-lg font-extrabold text-slate-950">
                  {editingClassroomId ? "Editar Turma" : "Nova Turma"}
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  O modelo docente ajusta automaticamente conforme a etapa de ensino.
                </p>
              </div>
              <button
                onClick={() => setClassroomModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={saveClassroom}
              className="p-6 space-y-5 max-h-[80vh] overflow-y-auto"
            >
              {/* Etapa */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Etapa de Ensino
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {EDUCATION_STAGES.map((st) => {
                    const selected = classroomForm.etapa === st.id;
                    return (
                      <button
                        type="button"
                        key={st.id}
                        onClick={() => handleStageChange(st.id)}
                        className={`rounded-xl p-3 text-left border transition-all cursor-pointer ${
                          selected
                            ? "bg-indigo-50 border-indigo-600 ring-1 ring-indigo-600"
                            : "bg-white border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <p className="text-xs font-extrabold text-slate-950">
                          {st.label}
                        </p>
                        <p className="text-[11px] font-medium text-slate-600 mt-0.5">
                          {st.helperText}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Nome, Série, Turno, Capacidade */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Série / Ano *
                  </label>
                  <select
                    value={classroomForm.serie}
                    onChange={(e) => {
                      const val = e.target.value;
                      setClassroomForm((prev) => ({
                        ...prev,
                        serie: val,
                        nome:
                          !editingClassroomId && !prev.nome
                            ? `${val} A`
                            : prev.nome,
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    {currentStageMeta.series.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nome da Turma *
                  </label>
                  <input
                    type="text"
                    required
                    value={classroomForm.nome}
                    onChange={(e) =>
                      setClassroomForm((prev) => ({ ...prev, nome: e.target.value }))
                    }
                    placeholder="Ex: 5º Ano A, 7º Ano B..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Turno
                  </label>
                  <select
                    value={classroomForm.turno}
                    onChange={(e) =>
                      setClassroomForm((prev) => ({ ...prev, turno: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    {TURNO_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Capacidade de Alunos
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={classroomForm.capacidade}
                    onChange={(e) =>
                      setClassroomForm((prev) => ({
                        ...prev,
                        capacidade: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              {/* Modelo Docente */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Modelo Docente da Turma
                  </span>
                  <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-300">
                    <button
                      type="button"
                      onClick={() => handleTeachingModelChange("polivalente")}
                      className={`rounded-md px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                        classroomForm.teachingModel === "polivalente"
                          ? "bg-emerald-600 text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      1 Professor (Polivalente)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTeachingModelChange("disciplinas")}
                      className={`rounded-md px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                        classroomForm.teachingModel === "disciplinas"
                          ? "bg-indigo-600 text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      Vários Professores (Disciplinas)
                    </button>
                  </div>
                </div>

                {classroomForm.teachingModel === "polivalente" ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Professor(a) Regente da Turma
                    </label>
                    <input
                      type="text"
                      list="registered-teachers-list"
                      value={classroomForm.regentTeacherName}
                      onChange={(e) =>
                        setClassroomForm((prev) => ({
                          ...prev,
                          regentTeacherName: e.target.value,
                        }))
                      }
                      placeholder="Selecione um professor cadastrado ou digite..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <p className="text-[11px] text-slate-600 mt-1">
                      Padrão para Educação Infantil e 1º ao 5º ano — {teachers.filter((t) => t.status !== "inativo").length} docentes cadastrados disponíveis para seleção rápida.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-700 font-medium">
                        Defina as disciplinas e os respectivos professores (6º ano em diante):
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={fillBnccSubjects}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-100 hover:bg-indigo-200 px-2.5 py-1 text-[11px] font-bold text-indigo-800 cursor-pointer"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>Grade BNCC</span>
                        </button>
                        <button
                          type="button"
                          onClick={addSubjectRow}
                          className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Disciplina</span>
                        </button>
                      </div>
                    </div>

                    {classroomForm.subjectAssignments.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">
                        Nenhuma disciplina adicionada ainda.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                        {classroomForm.subjectAssignments.map((row, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={row.disciplina}
                              onChange={(e) =>
                                updateSubjectRow(idx, "disciplina", e.target.value)
                              }
                              placeholder="Disciplina (ex: Matemática)"
                              className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                            />
                            <input
                              type="text"
                              list="registered-teachers-list"
                              value={row.professor}
                              onChange={(e) =>
                                updateSubjectRow(idx, "professor", e.target.value)
                              }
                              placeholder="Professor(a)"
                              className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => removeSubjectRow(idx)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              aria-label="Remover disciplina"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setClassroomModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {saving
                    ? "Salvando..."
                    : editingClassroomId
                    ? "Salvar Alterações"
                    : "Criar Turma"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: NOVO / EDITAR ALUNO ==================== */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div>
                <h2 className="text-lg font-extrabold text-slate-950">
                  {editingStudentId ? "Editar Ficha do Aluno" : "Matricular Novo Aluno"}
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  {activeSchool.nome} • {activeStudentsCount}/{activeSchool.studentLimit} alunos ativos
                </p>
              </div>
              <button
                onClick={() => setStudentModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={saveStudent}
              className="p-6 space-y-5 max-h-[80vh] overflow-y-auto"
            >
              {/* Plan limit warning/block banner */}
              {!editingStudentId &&
                studentForm.status === "ativo" &&
                isAtOrOverLimit && (
                  <div
                    className={`rounded-xl p-3.5 border flex items-start gap-2.5 text-xs ${
                      activeSchool.limitPolicy === "block"
                        ? "bg-rose-50 border-rose-200 text-rose-900"
                        : "bg-amber-50 border-amber-200 text-amber-900"
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        {activeSchool.limitPolicy === "block"
                          ? "Limite de alunos do plano atingido (Bloqueio ativo)"
                          : "Limite de alunos do plano atingido (Modo alerta)"}
                      </p>
                      <p className="mt-0.5">
                        {activeSchool.limitPolicy === "block"
                          ? `A escola já atingiu ${activeStudentsCount}/${activeSchool.studentLimit} alunos ativos. Ajuste a faixa em /admin para liberar novas matrículas ativas.`
                          : `A escola está com ${activeStudentsCount}/${activeSchool.studentLimit} alunos ativos. Você ainda pode matricular, mas recomendamos upgrade de faixa.`}
                      </p>
                    </div>
                  </div>
                )}

              {/* Dados do Aluno */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  Dados do Aluno
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nome Completo *
                    </label>
                    <input
                      type="text"
                      required
                      value={studentForm.nome}
                      onChange={(e) =>
                        setStudentForm((prev) => ({ ...prev, nome: e.target.value }))
                      }
                      placeholder="Ex: Lucas Costa Silva"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Turma
                    </label>
                    <select
                      value={studentForm.classroomId}
                      onChange={(e) =>
                        setStudentForm((prev) => ({
                          ...prev,
                          classroomId: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      required
                    >
                      <option value="">Selecione a turma...</option>
                      {classrooms.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome} • {c.turno} (
                          {c.teachingModel === "polivalente"
                            ? "1 prof."
                            : "Vários profs."}
                          )
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Status da Matrícula
                    </label>
                    <select
                      value={studentForm.status}
                      onChange={(e) =>
                        setStudentForm((prev) => ({
                          ...prev,
                          status: e.target.value as StudentStatus,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      <option value="ativo">Ativo</option>
                      <option value="inativo">Inativo</option>
                      <option value="transferido">Transferido</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Matrícula (opcional — auto-gerada)
                    </label>
                    <input
                      type="text"
                      value={studentForm.matricula}
                      onChange={(e) =>
                        setStudentForm((prev) => ({
                          ...prev,
                          matricula: e.target.value,
                        }))
                      }
                      placeholder="Ex: 2026-0011"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Data de Nascimento *
                    </label>
                    <input
                      type="date"
                      required
                      max={new Date().toISOString().slice(0, 10)}
                      value={studentForm.dataNascimento}
                      onChange={(e) =>
                        setStudentForm((prev) => ({
                          ...prev,
                          dataNascimento: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Observações Pedagógicas / Saúde
                    </label>
                    <input
                      type="text"
                      value={studentForm.observacoes}
                      onChange={(e) =>
                        setStudentForm((prev) => ({
                          ...prev,
                          observacoes: e.target.value,
                        }))
                      }
                      placeholder="Alergias, uso de óculos, acompanhamento pedagógico..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                </div>
              </div>

              {/* Responsável Pedagógico */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  Responsável Pedagógico (Principal)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nome do Responsável *
                    </label>
                    <input
                      type="text"
                      required
                      value={studentForm.guardianName}
                      onChange={(e) =>
                        setStudentForm((prev) => ({
                          ...prev,
                          guardianName: e.target.value,
                        }))
                      }
                      placeholder="Ex: Fernanda Costa"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Parentesco
                    </label>
                    <select
                      value={studentForm.guardianRelation}
                      onChange={(e) =>
                        setStudentForm((prev) => ({
                          ...prev,
                          guardianRelation: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      {GUARDIAN_RELATIONS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      WhatsApp *
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      maxLength={15}
                      required
                      value={studentForm.guardianPhone}
                      onChange={(e) =>
                        setStudentForm((prev) => ({
                          ...prev,
                          guardianPhone: formatPhoneBR(e.target.value),
                        }))
                      }
                      placeholder="(11) 99999-0000"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      E-mail
                    </label>
                    <input
                      type="email"
                      value={studentForm.guardianEmail}
                      onChange={(e) =>
                        setStudentForm((prev) => ({
                          ...prev,
                          guardianEmail: e.target.value,
                        }))
                      }
                      placeholder="responsavel@email.com"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                </div>
              </div>

              {/* Responsável Financeiro */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={studentForm.sameFinancialGuardian}
                    onChange={(e) =>
                      setStudentForm((prev) => ({
                        ...prev,
                        sameFinancialGuardian: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    O responsável financeiro é a mesma pessoa do responsável pedagógico
                  </span>
                </label>

                {!studentForm.sameFinancialGuardian && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Nome (Financeiro)
                      </label>
                      <input
                        type="text"
                        value={studentForm.financialGuardianName}
                        onChange={(e) =>
                          setStudentForm((prev) => ({
                            ...prev,
                            financialGuardianName: e.target.value,
                          }))
                        }
                        placeholder="Nome completo"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        CPF
                      </label>
                      <input
                        type="text"
                        value={studentForm.financialGuardianCpf}
                        onChange={(e) =>
                          setStudentForm((prev) => ({
                            ...prev,
                            financialGuardianCpf: e.target.value,
                          }))
                        }
                        placeholder="000.000.000-00"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        WhatsApp (Financeiro)
                      </label>
                      <input
                        type="tel"
                        inputMode="tel"
                        maxLength={15}
                        value={studentForm.financialGuardianPhone}
                        onChange={(e) =>
                          setStudentForm((prev) => ({
                            ...prev,
                            financialGuardianPhone: formatPhoneBR(e.target.value),
                          }))
                        }
                        placeholder="(11) 99999-0000"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {saving
                    ? "Salvando..."
                    : editingStudentId
                    ? "Salvar Ficha"
                    : "Confirmar Matrícula"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <datalist id="registered-teachers-list">
        {teachers
          .filter((t) => t.status !== "inativo")
          .map((t) => (
            <option key={t.id} value={t.nome}>
              {t.disciplinas.length > 0 ? t.disciplinas.join(", ") : t.formacao ?? ""}
            </option>
          ))}
      </datalist>

      {reportCardStudentId && (
        <StudentReportCardModal
          schoolId={activeSchool.id}
          schoolName={activeSchool.nome}
          anoLetivo={activeSchool.anoLetivo}
          studentId={reportCardStudentId}
          onClose={() => setReportCardStudentId(null)}
        />
      )}

      {declarationStudent && (
        <StudentDeclarationsModal
          schoolName={activeSchool.nome}
          schoolCity={activeSchool.cidade}
          anoLetivo={activeSchool.anoLetivo}
          student={declarationStudent}
          issuerName={user?.nome ?? "Secretaria Escolar"}
          onClose={() => setDeclarationStudent(null)}
        />
      )}

      <GeneratedCredentialsModal
        credentials={generatedCreds}
        onClose={() => setGeneratedCreds(null)}
      />

      {csvImportOpen && (
        <StudentCsvImportModal
          schoolId={activeSchool.id}
          schoolName={activeSchool.nome}
          onClose={() => setCsvImportOpen(false)}
          onImported={async (res) => {
            showToast(
              "Importação CSV concluída",
              `${res.importedCount} aluno(s) matriculado(s).`
            );
            await Promise.all([loadAcademicData(), refreshSchools()]);
          }}
        />
      )}
    </div>
  );
}
