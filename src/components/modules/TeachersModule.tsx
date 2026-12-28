"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Clock,
  Edit3,
  GraduationCap,
  Layers,
  Mail,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import {
  GeneratedCredentialsModal,
  GeneratedCredentialsPayload,
} from "@/components/auth/GeneratedCredentialsModal";
import {
  ALL_SUBJECT_SUGGESTIONS,
  TeacherRecord,
  TeacherStatus,
  TeacherType,
} from "@/lib/academic";

interface TeacherFormState {
  nome: string;
  email: string;
  telefone: string;
  formacao: string;
  tipoAtuacao: TeacherType;
  disciplinas: string[];
  cargaHoraria: number;
  status: TeacherStatus;
  observacoes: string;
}

const EMPTY_TEACHER_FORM: TeacherFormState = {
  nome: "",
  email: "",
  telefone: "",
  formacao: "",
  tipoAtuacao: "disciplinas",
  disciplinas: [],
  cargaHoraria: 20,
  status: "ativo",
  observacoes: "",
};

const TYPE_STYLES: Record<TeacherType, { label: string; classes: string }> = {
  polivalente: {
    label: "Regente Polivalente",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  disciplinas: {
    label: "Por Disciplina",
    classes: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  ambos: {
    label: "Regente + Disciplinas",
    classes: "bg-violet-50 text-violet-700 border-violet-200",
  },
};

const STATUS_STYLES: Record<TeacherStatus, { label: string; classes: string }> = {
  ativo: {
    label: "Ativo",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  afastado: {
    label: "Afastado",
    classes: "bg-amber-50 text-amber-800 border-amber-200",
  },
  inativo: {
    label: "Inativo",
    classes: "bg-slate-100 text-slate-700 border-slate-300",
  },
};

function getInitials(name: string): string {
  const cleaned = name
    .replace(/^profa?\.?\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return "PR";
  if (cleaned.length === 1) return cleaned[0].slice(0, 2).toUpperCase();
  return `${cleaned[0][0]}${cleaned[cleaned.length - 1][0]}`.toUpperCase();
}

export function TeachersModule() {
  const { activeSchool, showToast, refreshSchools, setActiveModule } = useRole();

  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<TeacherType | "todos">("todos");
  const [statusFilter, setStatusFilter] = useState<TeacherStatus | "todos">("todos");

  // Modal
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [generatedCreds, setGeneratedCreds] =
    useState<GeneratedCredentialsPayload | null>(null);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [form, setForm] = useState<TeacherFormState>(EMPTY_TEACHER_FORM);
  const [customSubject, setCustomSubject] = useState<string>("");

  const loadTeachers = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback") return;
    setLoading(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/teachers`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setTeachers(data.teachers ?? []);
      }
    } catch (err) {
      console.error("Failed to load teachers:", err);
      showToast("Erro ao carregar", "Não foi possível carregar o corpo docente.");
    } finally {
      setLoading(false);
    }
  }, [activeSchool.id, showToast]);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  // Computed KPIs
  const activeTeachers = useMemo(
    () => teachers.filter((t) => t.status === "ativo"),
    [teachers]
  );
  const afastadosCount = useMemo(
    () => teachers.filter((t) => t.status === "afastado").length,
    [teachers]
  );
  const polivalenteCount = useMemo(
    () =>
      teachers.filter(
        (t) => t.tipoAtuacao === "polivalente" || t.tipoAtuacao === "ambos"
      ).length,
    [teachers]
  );
  const disciplinasCount = useMemo(
    () =>
      teachers.filter(
        (t) => t.tipoAtuacao === "disciplinas" || t.tipoAtuacao === "ambos"
      ).length,
    [teachers]
  );
  const allocatedCount = useMemo(
    () => teachers.filter((t) => t.assignedClassrooms.length > 0).length,
    [teachers]
  );
  const totalWeeklyHours = useMemo(
    () => activeTeachers.reduce((acc, t) => acc + t.cargaHoraria, 0),
    [activeTeachers]
  );
  const avgWeeklyHours =
    activeTeachers.length > 0
      ? Math.round(totalWeeklyHours / activeTeachers.length)
      : 0;

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teachers.filter((t) => {
      if (typeFilter !== "todos" && t.tipoAtuacao !== typeFilter) return false;
      if (statusFilter !== "todos" && t.status !== statusFilter) return false;
      if (!q) return true;
      const inName = t.nome.toLowerCase().includes(q);
      const inFormacao = (t.formacao ?? "").toLowerCase().includes(q);
      const inEmail = (t.email ?? "").toLowerCase().includes(q);
      const inSubjects = t.disciplinas.some((d) => d.toLowerCase().includes(q));
      const inClassrooms = t.assignedClassrooms.some(
        (c) =>
          c.classroomName.toLowerCase().includes(q) ||
          (c.disciplina ?? "").toLowerCase().includes(q)
      );
      return inName || inFormacao || inEmail || inSubjects || inClassrooms;
    });
  }, [teachers, searchQuery, typeFilter, statusFilter]);

  const openNewModal = () => {
    setEditingTeacherId(null);
    setForm(EMPTY_TEACHER_FORM);
    setCustomSubject("");
    setModalOpen(true);
  };

  const openEditModal = (t: TeacherRecord) => {
    setEditingTeacherId(t.id);
    setForm({
      nome: t.nome,
      email: t.email ?? "",
      telefone: t.telefone ?? "",
      formacao: t.formacao ?? "",
      tipoAtuacao: t.tipoAtuacao,
      disciplinas: [...t.disciplinas],
      cargaHoraria: t.cargaHoraria,
      status: t.status,
      observacoes: t.observacoes ?? "",
    });
    setCustomSubject("");
    setModalOpen(true);
  };

  const toggleSubject = (subject: string) => {
    setForm((prev) => {
      const exists = prev.disciplinas.includes(subject);
      return {
        ...prev,
        disciplinas: exists
          ? prev.disciplinas.filter((s) => s !== subject)
          : [...prev.disciplinas, subject],
      };
    });
  };

  const addCustomSubject = () => {
    const trimmed = customSubject.trim();
    if (!trimmed) return;
    if (!form.disciplinas.includes(trimmed)) {
      setForm((prev) => ({
        ...prev,
        disciplinas: [...prev.disciplinas, trimmed],
      }));
    }
    setCustomSubject("");
  };

  const saveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) {
      showToast("Campo obrigatório", "Informe o nome do professor.");
      return;
    }

    setSaving(true);
    try {
      const url = editingTeacherId
        ? `/api/schools/${activeSchool.id}/teachers/${editingTeacherId}`
        : `/api/schools/${activeSchool.id}/teachers`;
      const method = editingTeacherId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("Erro ao salvar professor", data.error ?? "Tente novamente.");
        return;
      }

      showToast(
        editingTeacherId ? "Professor atualizado" : "Professor cadastrado",
        `${form.nome.trim()} foi salvo no corpo docente de ${activeSchool.nome}.`
      );
      setModalOpen(false);
      if (!editingTeacherId && data.generatedCredentials) {
        setGeneratedCreds({
          title: "Login do Professor Gerado",
          recipientName: data.teacher?.nome ?? form.nome.trim(),
          email: data.generatedCredentials.email,
          temporaryPassword: data.generatedCredentials.temporaryPassword,
          alreadyExisted: data.generatedCredentials.alreadyExisted,
          schoolName: activeSchool.nome,
        });
      }
      await loadTeachers();
    } finally {
      setSaving(false);
    }
  };

  const deleteTeacher = async (t: TeacherRecord) => {
    if (
      !window.confirm(
        `Excluir "${t.nome}" do corpo docente? Você poderá recadastrar ou restaurar o cenário de teste quando quiser.`
      )
    ) {
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/teachers/${t.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast("Erro ao excluir", data.error ?? "Tente novamente.");
        return;
      }
      showToast("Professor removido", `${t.nome} foi excluído.`);
      await loadTeachers();
    } finally {
      setSaving(false);
    }
  };

  const resetDemoScenario = async () => {
    if (
      teachers.length > 0 &&
      !window.confirm(
        `Restaurar o cenário fictício de teste em "${activeSchool.nome}"? Isso recriará os 15 professores fictícios, 6 turmas e 14 alunos.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/seed-demo`, {
        method: "POST",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(
          "Erro ao montar cenário",
          data.error ?? "Não foi possível gerar os dados fictícios."
        );
        return;
      }
      const data = await res.json();
      setTeachers(data.teachers ?? []);
      await refreshSchools();
      showToast(
        "Cenário de teste pronto",
        "15 professores fictícios, 6 turmas e 14 alunos foram restaurados."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 border border-indigo-200">
            <Users className="h-3.5 w-3.5" />
            <span>Corpo Docente • {activeSchool.nome}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-2 tracking-tight">
            Professores & Alocação
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Gerencie o corpo docente, disciplinas habilitadas, carga horária semanal e o{" "}
            <strong>vínculo automático</strong> com as turmas de Infantil, Fundamental e Médio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={resetDemoScenario}
            disabled={saving}
            title="Restaura os 15 professores, 6 turmas e 14 alunos fictícios para teste"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-bold text-amber-800 border border-amber-200 hover:bg-amber-100 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-amber-600" />
            <span>Cenário de Teste</span>
          </button>
          <button
            onClick={() => setActiveModule("alunos")}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-800 border border-slate-300 hover:bg-slate-50 shadow-2xs transition-colors cursor-pointer"
          >
            <GraduationCap className="h-4 w-4 text-indigo-600" />
            <span>Ver Turmas</span>
          </button>
          <button
            onClick={openNewModal}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 shadow-sm transition-colors cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            <span>Novo Professor</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Professores Ativos
            </p>
            <UserCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-950">
              {activeTeachers.length}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              de {teachers.length} cadastrados
            </span>
          </div>
          <p className="mt-2 text-[11px] font-semibold text-slate-600">
            {afastadosCount > 0
              ? `${afastadosCount} em afastamento / licença`
              : "Nenhum docente afastado"}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Perfil de Atuação
            </p>
            <Layers className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-950">
              {disciplinasCount}
            </span>
            <span className="text-xs font-semibold text-slate-500">por disciplina</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span className="rounded-md bg-emerald-50 text-emerald-700 px-2 py-0.5 border border-emerald-200">
              {polivalenteCount} regentes polivalentes
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Alocação em Turmas
            </p>
            <BookOpen className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-950">
              {allocatedCount}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              com turmas atribuídas
            </span>
          </div>
          <p className="mt-2 text-[11px] font-semibold text-slate-600">
            {Math.max(0, teachers.length - allocatedCount)} sem turma no momento
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Carga Horária Semanal
            </p>
            <Clock className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-950">
              {totalWeeklyHours}h
            </span>
            <span className="text-xs font-semibold text-slate-500">/ semana (ativos)</span>
          </div>
          <p className="mt-2 text-[11px] font-semibold text-slate-600">
            Média de {avgWeeklyHours}h semanais por docente
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nome, disciplina, formação ou turma..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "todos", label: "Todas atuações" },
                { id: "polivalente", label: "Polivalente" },
                { id: "disciplinas", label: "Disciplinas" },
                { id: "ambos", label: "Ambos" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setTypeFilter(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                  typeFilter === opt.id
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "todos", label: "Todos status" },
                { id: "ativo", label: "Ativos" },
                { id: "afastado", label: "Afastados" },
                { id: "inativo", label: "Inativos" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setStatusFilter(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                  statusFilter === opt.id
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Teachers Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-56 rounded-2xl bg-white border border-slate-200 animate-pulse p-5"
            />
          ))}
        </div>
      ) : filteredTeachers.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-300/80 p-10 text-center shadow-2xs">
          <Users className="h-10 w-10 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 mt-3">
            Nenhum professor encontrado
          </h3>
          <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
            Ajuste os filtros de busca ou cadastre um novo docente para começar a alocar nas turmas.
          </p>
          <div className="mt-4 flex justify-center gap-2.5">
            <button
              onClick={openNewModal}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Cadastrar Professor</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredTeachers.map((t) => {
            const typeMeta = TYPE_STYLES[t.tipoAtuacao];
            const statusMeta = STATUS_STYLES[t.status];

            return (
              <div
                key={t.id}
                className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs flex flex-col justify-between gap-4 hover:border-indigo-300 transition-colors"
              >
                <div className="space-y-3.5">
                  {/* Card Top */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white text-xs font-extrabold shrink-0 shadow-2xs">
                        {getInitials(t.nome)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-950 truncate">
                          {t.nome}
                        </h3>
                        <p className="text-xs font-medium text-slate-600 truncate">
                          {t.formacao || "Formação não informada"}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${statusMeta.classes}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  {/* Role + Workload Pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${typeMeta.classes}`}
                    >
                      {typeMeta.label}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-1 text-[11px] font-bold">
                      <Clock className="h-3 w-3 text-slate-500" />
                      {t.cargaHoraria}h/sem
                    </span>
                  </div>

                  {/* Contact Info */}
                  <div className="space-y-1 text-xs text-slate-600">
                    {t.telefone && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{t.telefone}</span>
                      </div>
                    )}
                    {t.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{t.email}</span>
                      </div>
                    )}
                  </div>

                  {/* Disciplinas */}
                  {t.disciplinas.length > 0 && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Disciplinas habilitadas
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {t.disciplinas.map((subj) => (
                          <span
                            key={subj}
                            className="rounded-md bg-slate-100 text-slate-800 px-2 py-0.5 text-[11px] font-semibold border border-slate-200"
                          >
                            {subj}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Assigned Classrooms */}
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Alocação em turmas ({t.assignedClassrooms.length})
                    </p>
                    {t.assignedClassrooms.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">
                        Nenhuma turma vinculada ainda.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {t.assignedClassrooms.map((a, idx) => (
                          <span
                            key={`${a.classroomId}-${a.disciplina ?? "reg"}-${idx}`}
                            className={`rounded-lg px-2 py-1 text-[11px] font-semibold border ${
                              a.role === "regente"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-indigo-50 text-indigo-800 border-indigo-200"
                            }`}
                          >
                            {a.classroomName}
                            {a.role === "regente"
                              ? " • Regente"
                              : a.disciplina
                              ? ` • ${a.disciplina}`
                              : ""}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {t.observacoes && (
                    <p className="text-[11px] text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-200/80 leading-relaxed">
                      {t.observacoes}
                    </p>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    onClick={() => openEditModal(t)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    onClick={() => deleteTeacher(t)}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Excluir</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-300 shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200">
              <div>
                <h2 className="text-lg font-extrabold text-slate-950">
                  {editingTeacherId ? "Editar Professor" : "Novo Professor"}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Os professores cadastrados ficam disponíveis para vínculo direto nas turmas.
                </p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveTeacher} className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Nome completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nome}
                    onChange={(e) => setForm({ ...form, nome: e.target.value })}
                    placeholder="Ex: Prof. Roberto Nascimento"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Formação acadêmica
                  </label>
                  <input
                    type="text"
                    value={form.formacao}
                    onChange={(e) => setForm({ ...form, formacao: e.target.value })}
                    placeholder="Ex: Licenciatura em Matemática • Pós em Educação"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    WhatsApp / Telefone
                  </label>
                  <input
                    type="text"
                    value={form.telefone}
                    onChange={(e) => setForm({ ...form, telefone: e.target.value })}
                    placeholder="(11) 99999-0000"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    E-mail institucional
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="professor@escola.edu.br"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Perfil de atuação
                  </label>
                  <select
                    value={form.tipoAtuacao}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        tipoAtuacao: e.target.value as TeacherType,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="polivalente">Regente Polivalente (Infantil / Fund. I)</option>
                    <option value="disciplinas">Por Disciplina (Fund. II / Médio)</option>
                    <option value="ambos">Ambos (Polivalente e Disciplinas)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Carga horária (h/sem)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={form.cargaHoraria}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          cargaHoraria: Math.max(1, Number(e.target.value) || 20),
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Status
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          status: e.target.value as TeacherStatus,
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      <option value="ativo">Ativo</option>
                      <option value="afastado">Afastado</option>
                      <option value="inativo">Inativo</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Disciplinas Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Disciplinas habilitadas
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {ALL_SUBJECT_SUGGESTIONS.map((subj) => {
                    const selected = form.disciplinas.includes(subj);
                    return (
                      <button
                        type="button"
                        key={subj}
                        onClick={() => toggleSubject(subj)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer ${
                          selected
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {subj}
                      </button>
                    );
                  })}
                </div>

                {/* Custom subjects added that aren't in suggestions */}
                {form.disciplinas.filter((d) => !ALL_SUBJECT_SUGGESTIONS.includes(d))
                  .length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    {form.disciplinas
                      .filter((d) => !ALL_SUBJECT_SUGGESTIONS.includes(d))
                      .map((subj) => (
                        <button
                          type="button"
                          key={subj}
                          onClick={() => toggleSubject(subj)}
                          className="inline-flex items-center gap-1 rounded-lg bg-violet-600 text-white px-2.5 py-1 text-xs font-semibold cursor-pointer"
                        >
                          <span>{subj}</span>
                          <X className="h-3 w-3" />
                        </button>
                      ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customSubject}
                    onChange={(e) => setCustomSubject(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomSubject();
                      }
                    }}
                    placeholder="Adicionar outra disciplina (ex: Robótica, Música)..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                  <button
                    type="button"
                    onClick={addCustomSubject}
                    className="rounded-xl bg-slate-100 hover:bg-slate-200 px-3.5 py-2 text-xs font-bold text-slate-800 border border-slate-300 cursor-pointer"
                  >
                    Adicionar
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Observações pedagógicas / administrativas
                </label>
                <textarea
                  rows={2}
                  value={form.observacoes}
                  onChange={(e) =>
                    setForm({ ...form, observacoes: e.target.value })
                  }
                  placeholder="Ex: Disponibilidade de turno, coordenação de projeto, substituição..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl px-5 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {saving
                    ? "Salvando..."
                    : editingTeacherId
                    ? "Salvar alterações"
                    : "Cadastrar Professor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <GeneratedCredentialsModal
        credentials={generatedCreds}
        onClose={() => setGeneratedCreds(null)}
      />
    </div>
  );
}
