"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Crown,
  Edit3,
  GraduationCap,
  KeyRound,
  Lock,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import {
  ALL_STAFF_PERMISSIONS,
  STAFF_PERMISSION_CATALOG,
  STAFF_PERMISSION_PRESETS,
  StaffPermission,
} from "@/lib/permissions";

interface SchoolUserDto {
  id: string;
  email: string;
  nome: string;
  cargo: string | null;
  role: "direcao" | "professor" | "responsavel";
  isSchoolAdmin: boolean;
  permissions: StaffPermission[];
  schoolId: string | null;
  studentId: string | null;
  studentName: string | null;
  studentMatricula: string | null;
  ativo: boolean;
  createdAt: string;
}

interface StudentOption {
  id: string;
  nome: string;
  matricula: string;
  classroomName: string | null;
}

type AccessKind = "superuser" | "staff" | "professor" | "responsavel";

interface UserFormState {
  nome: string;
  email: string;
  cargo: string;
  password: string;
  accessKind: AccessKind;
  permissions: StaffPermission[];
  studentId: string;
  ativo: boolean;
}

const EMPTY_FORM: UserFormState = {
  nome: "",
  email: "",
  cargo: "",
  password: "",
  accessKind: "staff",
  permissions: ["dashboard", "alunos", "comunicados", "calendario"],
  studentId: "",
  ativo: true,
};

const PERMISSION_LABEL_MAP = new Map(
  STAFF_PERMISSION_CATALOG.map((p) => [p.key, p.label])
);

export function UsersModule() {
  const { activeSchool, user: currentUser, showToast, setActiveModule } = useRole();
  const [users, setUsers] = useState<SchoolUserDto[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterKind, setFilterKind] = useState<"todos" | AccessKind>("todos");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<SchoolUserDto | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [studentClassroomFilter, setStudentClassroomFilter] = useState<string>("todas");
  const [studentSearchQuery, setStudentSearchQuery] = useState<string>("");

  const canManage =
    currentUser?.role === "admin" ||
    (currentUser?.role === "direcao" && currentUser?.isSchoolAdmin);

  const loadData = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback" || !canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [usersRes, studentsRes] = await Promise.all([
        fetch(`/api/schools/${activeSchool.id}/users`, { cache: "no-store" }),
        fetch(`/api/schools/${activeSchool.id}/students`, { cache: "no-store" }),
      ]);
      if (usersRes.ok) {
        const data = await usersRes.json();
        setUsers(Array.isArray(data.users) ? data.users : []);
      }
      if (studentsRes.ok) {
        const sData = await studentsRes.json();
        setStudents(
          Array.isArray(sData.students)
            ? sData.students.map(
                (s: {
                  id: string;
                  nome: string;
                  matricula: string;
                  classroom?: { nome?: string | null } | null;
                }) => ({
                  id: s.id,
                  nome: s.nome,
                  matricula: s.matricula,
                  classroomName: s.classroom?.nome ?? null,
                })
              )
            : []
        );
      }
    } catch (err) {
      console.error("Failed to load school users:", err);
    } finally {
      setLoading(false);
    }
  }, [activeSchool.id, canManage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getAccessKind = (u: SchoolUserDto): AccessKind => {
    if (u.role === "direcao") return u.isSchoolAdmin ? "superuser" : "staff";
    return u.role;
  };

  const studentClassroomOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const st of students) {
      if (st.classroomName) {
        counts.set(st.classroomName, (counts.get(st.classroomName) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b, "pt-BR"))
      .map(([name, count]) => ({ name, count }));
  }, [students]);

  const filteredModalStudents = useMemo(() => {
    const q = studentSearchQuery.trim().toLowerCase();
    return students
      .filter((st) => {
        if (studentClassroomFilter === "__sem_turma__") {
          if (st.classroomName) return false;
        } else if (studentClassroomFilter !== "todas") {
          if (st.classroomName !== studentClassroomFilter) return false;
        }
        if (q) {
          return (
            st.nome.toLowerCase().includes(q) ||
            st.matricula.toLowerCase().includes(q) ||
            (st.classroomName ?? "").toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [students, studentClassroomFilter, studentSearchQuery]);

  const selectedModalStudent = useMemo(
    () => students.find((st) => st.id === form.studentId) ?? null,
    [students, form.studentId]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filterKind !== "todos" && getAccessKind(u) !== filterKind) {
        return false;
      }
      if (!q) return true;
      return (
        u.nome.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.cargo ?? "").toLowerCase().includes(q)
      );
    });
  }, [users, search, filterKind]);

  const counts = useMemo(() => {
    let superusers = 0;
    let staff = 0;
    let professores = 0;
    let responsaveis = 0;
    for (const u of users) {
      const kind = getAccessKind(u);
      if (kind === "superuser") superusers += 1;
      else if (kind === "staff") staff += 1;
      else if (kind === "professor") professores += 1;
      else responsaveis += 1;
    }
    return { total: users.length, superusers, staff, professores, responsaveis };
  }, [users]);

  const openCreateModal = () => {
    setEditingUser(null);
    setForm({
      ...EMPTY_FORM,
      studentId: students[0]?.id ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (target: SchoolUserDto) => {
    setEditingUser(target);
    setForm({
      nome: target.nome,
      email: target.email,
      cargo: target.cargo ?? "",
      password: "",
      accessKind: getAccessKind(target),
      permissions:
        target.permissions.length > 0
          ? target.permissions
          : ["dashboard", "alunos"],
      studentId: target.studentId ?? students[0]?.id ?? "",
      ativo: target.ativo,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const togglePermission = (perm: StaffPermission) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.nome.trim() || !form.email.trim()) {
      setFormError("Nome e e-mail são obrigatórios.");
      return;
    }
    if (!editingUser && form.password.length < 8) {
      setFormError("A senha inicial deve ter pelo menos 8 caracteres.");
      return;
    }
    if (form.accessKind === "staff" && form.permissions.length === 0) {
      setFormError("Selecione pelo menos um módulo para o colaborador.");
      return;
    }
    if (form.accessKind === "responsavel" && !form.studentId) {
      setFormError("Selecione o aluno vinculado ao responsável.");
      return;
    }

    setSaving(true);
    try {
      const role =
        form.accessKind === "superuser" || form.accessKind === "staff"
          ? "direcao"
          : form.accessKind;
      const isSchoolAdmin = form.accessKind === "superuser";
      const permissions =
        form.accessKind === "superuser"
          ? ALL_STAFF_PERMISSIONS
          : form.accessKind === "staff"
          ? form.permissions
          : [];

      const payload: Record<string, unknown> = {
        nome: form.nome.trim(),
        email: form.email.trim().toLowerCase(),
        cargo: form.cargo.trim() || null,
        role,
        isSchoolAdmin,
        permissions,
        studentId: role === "responsavel" ? form.studentId : null,
        ativo: form.ativo,
      };
      if (form.password) {
        payload.password = form.password;
      }

      const url = editingUser
        ? `/api/schools/${activeSchool.id}/users/${editingUser.id}`
        : `/api/schools/${activeSchool.id}/users`;

      const res = await fetch(url, {
        method: editingUser ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error ?? "Não foi possível salvar o usuário.");
        return;
      }

      if (editingUser) {
        setUsers((prev) =>
          prev.map((u) => (u.id === editingUser.id ? data.user : u))
        );
        showToast(
          "Usuário atualizado",
          `Permissões e dados de ${data.user.nome} foram salvos.`
        );
      } else {
        setUsers((prev) => [data.user, ...prev]);
        showToast(
          "Usuário cadastrado",
          `${data.user.nome} já pode fazer login com o e-mail ${data.user.email}.`
        );
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (target: SchoolUserDto) => {
    const res = await fetch(
      `/api/schools/${activeSchool.id}/users/${target.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativo: !target.ativo }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast("Ação bloqueada", data.error ?? "Erro ao alterar status.");
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === target.id ? data.user : u)));
    showToast(
      data.user.ativo ? "Usuário reativado" : "Usuário desativado",
      data.user.ativo
        ? `${data.user.nome} voltou a ter acesso.`
        : `As sessões ativas de ${data.user.nome} foram encerradas.`
    );
  };

  const handleDelete = async (target: SchoolUserDto) => {
    if (
      !window.confirm(
        `Deseja excluir permanentemente o usuário "${target.nome}" (${target.email})?`
      )
    ) {
      return;
    }
    const res = await fetch(
      `/api/schools/${activeSchool.id}/users/${target.id}`,
      { method: "DELETE" }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast("Não foi possível excluir", data.error ?? "Tente novamente.");
      return;
    }
    setUsers((prev) => prev.filter((u) => u.id !== target.id));
    showToast("Usuário excluído", `${target.nome} foi removido da escola.`);
  };

  if (!canManage) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="text-base font-extrabold text-slate-900">
          Acesso restrito ao Superusuário da Direção
        </h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Apenas a Direção Geral (Superusuário) pode cadastrar colaboradores,
          definir permissões por módulo ou gerenciar contas de acesso.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-[11px] font-bold text-indigo-700 mb-2">
            <Crown className="h-3.5 w-3.5" />
            <span>Controle Exclusivo do Superusuário da Direção</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950">
            Usuários & Permissões
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Cadastre superusuários, colaboradores da direção com autonomia
            limitada por módulo, professores e responsáveis.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-xs font-bold shadow-sm transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Novo Usuário</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-slate-500 uppercase">
            Total de Contas
          </p>
          <p className="text-2xl font-extrabold text-slate-950 mt-1">
            {counts.total}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Vinculadas à escola
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-indigo-200/80 p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-indigo-700 uppercase">
            Superusuários Direção
          </p>
          <p className="text-2xl font-extrabold text-indigo-700 mt-1">
            {counts.superusers}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Autonomia total + gestão de acessos
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-amber-200/80 p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-amber-700 uppercase">
            Colaboradores Direção
          </p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1">
            {counts.staff}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Autonomia limitada por módulo
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-emerald-200/80 p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-emerald-700 uppercase">
            Professores & Famílias
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">
            {counts.professores + counts.responsaveis}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {counts.professores} prof. • {counts.responsaveis} resp.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, e-mail ou cargo..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 pl-9 pr-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "todos", label: "Todos" },
                { id: "superuser", label: "Superusuários" },
                { id: "staff", label: "Colaboradores" },
                { id: "professor", label: "Professores" },
                { id: "responsavel", label: "Responsáveis" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterKind(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  filterKind === tab.id
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Users List */}
        {loading ? (
          <div className="py-10 text-center text-xs font-semibold text-slate-500">
            Carregando usuários da escola...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Nenhum usuário encontrado com os filtros selecionados.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredUsers.map((u) => {
              const kind = getAccessKind(u);
              return (
                <div
                  key={u.id}
                  className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-950">
                        {u.nome}
                      </p>
                      {kind === "superuser" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 text-indigo-800 px-2.5 py-0.5 text-[10px] font-bold">
                          <Crown className="h-3 w-3" />
                          Superusuário Direção
                        </span>
                      )}
                      {kind === "staff" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[10px] font-bold">
                          <UserCog className="h-3 w-3" />
                          Colaborador Direção
                        </span>
                      )}
                      {kind === "professor" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[10px] font-bold">
                          <UserCheck className="h-3 w-3" />
                          Professor
                        </span>
                      )}
                      {kind === "responsavel" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 text-sky-800 px-2.5 py-0.5 text-[10px] font-bold">
                          <GraduationCap className="h-3 w-3" />
                          Responsável
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          u.ativo
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        {u.ativo ? "Ativo" : "Desativado"}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">
                      {u.email}
                      {u.cargo ? ` • ${u.cargo}` : ""}
                      {u.role === "responsavel" && u.studentName
                        ? ` • Aluno: ${u.studentName} (${u.studentMatricula})`
                        : ""}
                    </p>

                    {kind === "staff" && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {u.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                          >
                            {PERMISSION_LABEL_MAP.get(perm) ?? perm}
                          </span>
                        ))}
                      </div>
                    )}
                    {kind === "superuser" && (
                      <p className="text-[11px] font-medium text-indigo-700">
                        Acesso total a todos os módulos contratados + cadastro e
                        controle de usuários
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-800 transition-colors cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(u)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                        u.ativo
                          ? "bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200"
                          : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200"
                      }`}
                    >
                      {u.ativo ? "Desativar" : "Reativar"}
                    </button>
                    {currentUser?.id !== u.id && (
                      <button
                        type="button"
                        onClick={() => handleDelete(u)}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Excluir usuário"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Shield className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-950">
                    {editingUser ? "Editar Usuário & Permissões" : "Novo Usuário da Escola"}
                  </h2>
                  <p className="text-[11px] text-slate-600">
                    {activeSchool.nome}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Access Kind Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Nível de Acesso / Perfil
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: "superuser",
                        title: "Superusuário da Direção",
                        desc: "Poder total + gerencia usuários",
                        icon: Crown,
                      },
                      {
                        id: "staff",
                        title: "Colaborador da Direção",
                        desc: "Autonomia limitada por módulo",
                        icon: UserCog,
                      },
                      {
                        id: "responsavel",
                        title: "2º Responsável (Adicional)",
                        desc: "O 1º já é criado na matrícula do aluno",
                        icon: Users,
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const selected = form.accessKind === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, accessKind: opt.id }))
                        }
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                          selected
                            ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 mt-0.5 shrink-0 ${
                            selected ? "text-indigo-700" : "text-slate-500"
                          }`}
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            {opt.title}
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {opt.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {!editingUser && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50/70 border border-emerald-200 px-3.5 py-2.5 text-[11px] text-emerald-950">
                      <span className="flex items-center gap-1.5 font-medium">
                        <UserCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                        <span>
                          <strong>Professores</strong> são cadastrados na aba{" "}
                          <strong>Professores</strong> (login gerado automaticamente).
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setModalOpen(false);
                          setActiveModule("professores");
                        }}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white shrink-0 cursor-pointer"
                      >
                        Ir para Professores →
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-600 px-1">
                      <strong>Dica:</strong> O 1º responsável do aluno já é criado
                      automaticamente na matrícula e aparece nesta lista. Use{" "}
                      <em>2º Responsável (Adicional)</em> acima apenas se pai e mãe
                      precisarem de logins separados para o mesmo aluno.
                    </p>
                  </div>
                )}
              </div>

              {/* Basic Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Nome completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nome}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, nome: e.target.value }))
                    }
                    placeholder="Ex: Maria Clara Oliveira"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    {form.accessKind === "professor"
                      ? "Matéria / Disciplina"
                      : "Cargo / Função"}
                  </label>
                  <input
                    type="text"
                    list={
                      form.accessKind === "professor"
                        ? "professor-subjects-datalist"
                        : undefined
                    }
                    value={form.cargo}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, cargo: e.target.value }))
                    }
                    placeholder={
                      form.accessKind === "professor"
                        ? "Ex: Matemática, Português ou Polivalente"
                        : "Ex: Auxiliar de Secretaria"
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  {form.accessKind === "professor" && (
                    <datalist id="professor-subjects-datalist">
                      <option value="Polivalente (Regente)" />
                      <option value="Matemática" />
                      <option value="Português" />
                      <option value="Ciências" />
                      <option value="História" />
                      <option value="Geografia" />
                      <option value="Inglês" />
                      <option value="Educação Física" />
                      <option value="Artes" />
                      <option value="Física" />
                      <option value="Química" />
                      <option value="Biologia" />
                      <option value="Redação" />
                    </datalist>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    E-mail de login *
                  </label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editingUser)}
                    value={form.email}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, email: e.target.value }))
                    }
                    placeholder="usuario@escola.com.br"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    {editingUser ? "Nova senha (opcional)" : "Senha inicial *"}
                  </label>
                  <div className="relative">
                    <KeyRound className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required={!editingUser}
                      minLength={8}
                      value={form.password}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          password: e.target.value,
                        }))
                      }
                      placeholder={
                        editingUser
                          ? "Deixe vazio para manter atual"
                          : "Mínimo 8 caracteres"
                      }
                      className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Granular Permissions for Limited Staff */}
              {form.accessKind === "staff" && (
                <div className="rounded-2xl bg-amber-50/60 border border-amber-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                        <ShieldAlert className="h-4 w-4 text-amber-700" />
                        <span>Permissões do Colaborador (Autonomia Limitada)</span>
                      </p>
                      <p className="text-[11px] text-amber-800">
                        Este colaborador só verá e poderá operar os módulos
                        marcados abaixo (sem acesso a Usuários).
                      </p>
                    </div>
                  </div>

                  {/* Presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase text-amber-800 mr-1">
                      Atalhos:
                    </span>
                    {STAFF_PERMISSION_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            cargo: prev.cargo || preset.cargo,
                            permissions: [...preset.permissions],
                          }))
                        }
                        className="rounded-lg bg-white hover:bg-amber-100 border border-amber-300 px-2.5 py-1 text-[11px] font-bold text-amber-900 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {/* Checkboxes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {STAFF_PERMISSION_CATALOG.map((perm) => {
                      const checked = form.permissions.includes(perm.key);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                            checked
                              ? "bg-white border-indigo-400"
                              : "bg-white/60 border-amber-200/80 hover:bg-white"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePermission(perm.key)}
                            className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              {perm.label}
                            </p>
                            <p className="text-[10px] text-slate-600 leading-snug">
                              {perm.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Student Link for Responsavel */}
              {form.accessKind === "responsavel" && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-extrabold text-slate-800">
                      Aluno vinculado *
                    </label>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {filteredModalStudents.length} de {students.length} aluno
                      {students.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  {selectedModalStudent && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-extrabold text-indigo-950 truncate block">
                          Selecionado: {selectedModalStudent.nome}
                        </span>
                        <span className="text-[11px] text-indigo-700">
                          {selectedModalStudent.classroomName ?? "Sem turma"} • Matrícula{" "}
                          {selectedModalStudent.matricula}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, studentId: "" }))
                        }
                        className="text-[11px] font-bold text-indigo-700 hover:underline shrink-0 cursor-pointer"
                      >
                        Trocar
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        1. Filtrar por turma
                      </label>
                      <select
                        value={studentClassroomFilter}
                        onChange={(e) => {
                          setStudentClassroomFilter(e.target.value);
                          setStudentSearchQuery("");
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="todas">
                          Todas as turmas ({students.length})
                        </option>
                        {studentClassroomOptions.map((room) => (
                          <option key={room.name} value={room.name}>
                            {room.name} ({room.count} aluno{room.count === 1 ? "" : "s"})
                          </option>
                        ))}
                        <option value="__sem_turma__">Sem turma vinculada</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        2. Buscar por nome ou matrícula
                      </label>
                      <div className="relative">
                        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={studentSearchQuery}
                          onChange={(e) => setStudentSearchQuery(e.target.value)}
                          placeholder="Digite o nome do aluno..."
                          className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                    {filteredModalStudents.length === 0 ? (
                      <p className="p-3 text-center text-xs text-slate-500">
                        Nenhum aluno encontrado com esse filtro.
                      </p>
                    ) : (
                      filteredModalStudents.slice(0, 60).map((st) => {
                        const isSelected = form.studentId === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({ ...prev, studentId: st.id }))
                            }
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-indigo-50 text-indigo-950 font-bold"
                                : "hover:bg-slate-50 text-slate-800"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{st.nome}</p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {st.classroomName ?? "Sem turma"} • Matrícula {st.matricula}
                              </p>
                            </div>
                            {isSelected && (
                              <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white shrink-0">
                                Selecionado
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                  {filteredModalStudents.length > 60 && (
                    <p className="text-[10px] text-slate-500">
                      Mostrando 60 de {filteredModalStudents.length} resultados. Digite o nome ou escolha uma turma para refinar.
                    </p>
                  )}
                </div>
              )}

              {formError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {saving
                      ? "Salvando..."
                      : editingUser
                      ? "Salvar Alterações"
                      : "Cadastrar Usuário"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
