"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BellRing,
  Eye,
  EyeOff,
  MessageSquare,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import {
  OccurrenceCategory,
  StudentOccurrenceRecord,
  StudentRecord,
  TeacherRecord,
} from "@/lib/academic";

const TYPE_META: Record<
  OccurrenceCategory,
  { label: string; classes: string }
> = {
  elogio: {
    label: "Elogio",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  recado: {
    label: "Recado",
    classes: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  atencao: {
    label: "Ponto de Atenção",
    classes: "bg-amber-50 text-amber-800 border-amber-200",
  },
  ocorrencia: {
    label: "Ocorrência",
    classes: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function OccurrencesModule() {
  const { user, activeSchool, showToast } = useRole();
  const isRealProfessor = user?.role === "professor";

  const [occurrences, setOccurrences] = useState<StudentOccurrenceRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const [typeFilter, setTypeFilter] = useState<"todos" | OccurrenceCategory>("todos");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Modal
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [studentId, setStudentId] = useState<string>("");
  const [teacherName, setTeacherName] = useState<string>("");
  const [tipo, setTipo] = useState<OccurrenceCategory>("elogio");
  const [titulo, setTitulo] = useState<string>("");
  const [descricao, setDescricao] = useState<string>("");
  const [data, setData] = useState<string>(getTodayIso);
  const [visibleToFamily, setVisibleToFamily] = useState<boolean>(true);

  const loadData = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback") return;
    setLoading(true);
    try {
      const [occRes, stuRes, teaRes] = await Promise.all([
        fetch(`/api/schools/${activeSchool.id}/occurrences`, {
          cache: "no-store",
        }),
        fetch(`/api/schools/${activeSchool.id}/students`, {
          cache: "no-store",
        }),
        fetch(`/api/schools/${activeSchool.id}/teachers`, {
          cache: "no-store",
        }),
      ]);

      if (occRes.ok) {
        const d = await occRes.json();
        setOccurrences(d.occurrences ?? []);
      }
      let loadedTeachers: TeacherRecord[] = [];
      if (teaRes.ok) {
        const d = await teaRes.json();
        loadedTeachers = d.teachers ?? [];
        setTeachers(loadedTeachers);
      }

      if (stuRes.ok) {
        const d = await stuRes.json();
        let activeList: StudentRecord[] = (d.students ?? []).filter(
          (s: StudentRecord) => s.status === "ativo"
        );
        if (isRealProfessor && user) {
          const me = loadedTeachers.find(
            (t) =>
              (t.email &&
                t.email.trim().toLowerCase() === user.email.trim().toLowerCase()) ||
              t.nome.trim().toLowerCase() === user.nome.trim().toLowerCase()
          );
          const myRoomIds = new Set(
            (me?.assignedClassrooms ?? []).map((a) => a.classroomId)
          );
          activeList = activeList.filter(
            (s) => s.classroomId && myRoomIds.has(s.classroomId)
          );
        }
        setStudents(activeList);
      }

      if (isRealProfessor && user) {
        setTeacherName(user.nome);
      } else if (loadedTeachers.length > 0) {
        setTeacherName((prev) => prev || user?.nome || loadedTeachers[0].nome);
      }
    } finally {
      setLoading(false);
    }
  }, [activeSchool.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return occurrences.filter((o) => {
      if (typeFilter !== "todos" && o.tipo !== typeFilter) return false;
      if (!q) return true;
      return (
        o.studentName.toLowerCase().includes(q) ||
        o.titulo.toLowerCase().includes(q) ||
        o.descricao.toLowerCase().includes(q) ||
        o.teacherName.toLowerCase().includes(q)
      );
    });
  }, [occurrences, typeFilter, searchQuery]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !titulo.trim() || !descricao.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/occurrences`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          teacherName,
          tipo,
          titulo: titulo.trim(),
          descricao: descricao.trim(),
          data,
          visibleToFamily,
        }),
      });
      if (!res.ok) {
        showToast("Erro ao salvar", "Não foi possível registrar.");
        return;
      }
      setModalOpen(false);
      setTitulo("");
      setDescricao("");
      showToast(
        "Registro salvo!",
        visibleToFamily
          ? "Salvo no histórico e visível para a família no Portal do Responsável."
          : "Salvo somente para acompanhamento interno da coordenação."
      );
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (occ: StudentOccurrenceRecord) => {
    if (!window.confirm(`Excluir o registro "${occ.titulo}"?`)) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/occurrences/${occ.id}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        showToast("Registro excluído", `"${occ.titulo}" foi removido.`);
        await loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
            <BellRing className="h-3.5 w-3.5" />
            <span>Acompanhamento Pedagógico • {activeSchool.nome}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-2 tracking-tight">
            Ocorrências, Elogios & Recados
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Registre elogios, recados diretos para a família ou pontos de atenção pedagógica sem precisar usar seu WhatsApp pessoal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-sm font-bold shadow-sm cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Novo Registro</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por aluno, título, descrição ou professor..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "todos", label: "Todos" },
              { id: "elogio", label: "Elogios" },
              { id: "recado", label: "Recados" },
              { id: "atencao", label: "Atenção" },
              { id: "ocorrencia", label: "Ocorrências" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTypeFilter(opt.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                typeFilter === opt.id
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-300/80 p-10 text-center text-sm text-slate-500">
          Nenhum registro encontrado com os filtros atuais.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((occ) => {
            const meta = TYPE_META[occ.tipo] ?? TYPE_META.recado;
            return (
              <div
                key={occ.id}
                className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${meta.classes}`}
                    >
                      {occ.tipo === "elogio" ? (
                        <Award className="h-3 w-3" />
                      ) : occ.tipo === "ocorrencia" ? (
                        <ShieldAlert className="h-3 w-3" />
                      ) : occ.tipo === "atencao" ? (
                        <AlertTriangle className="h-3 w-3" />
                      ) : (
                        <MessageSquare className="h-3 w-3" />
                      )}
                      {meta.label}
                    </span>

                    <span className="text-xs font-extrabold text-slate-900">
                      {occ.studentName}
                    </span>
                    {occ.classroomName && (
                      <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {occ.classroomName}
                      </span>
                    )}

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        occ.visibleToFamily
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {occ.visibleToFamily ? (
                        <>
                          <Eye className="h-3 w-3" />
                          Visível à família
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" />
                          Somente interno
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">
                      {formatDateBR(occ.data)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(occ)}
                      disabled={saving}
                      title="Excluir registro"
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <h3 className="text-base font-extrabold text-slate-950">
                  {occ.titulo}
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {occ.descricao}
                </p>
                <p className="text-[11px] text-slate-500">
                  Registrado por <strong>{occ.teacherName}</strong>
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">
                  Novo Registro Pedagógico
                </h2>
                <p className="text-xs text-slate-600">
                  Fica salvo no histórico do aluno e opcionalmente visível para a família.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Aluno *
                  </label>
                  <select
                    required
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 bg-white"
                  >
                    <option value="">Selecione o aluno...</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome} ({s.classroom?.nome ?? "Sem turma"})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Professor responsável
                  </label>
                  {isRealProfessor ? (
                    <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-900">
                      {user?.nome}
                    </div>
                  ) : (
                    <select
                      value={teacherName}
                      onChange={(e) => setTeacherName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 bg-white"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.nome}>
                          {t.nome}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tipo de registro
                  </label>
                  <select
                    value={tipo}
                    onChange={(e) =>
                      setTipo(e.target.value as OccurrenceCategory)
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 bg-white"
                  >
                    <option value="elogio">Elogio</option>
                    <option value="recado">Recado à Família</option>
                    <option value="atencao">Ponto de Atenção</option>
                    <option value="ocorrencia">Ocorrência</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Data
                  </label>
                  <input
                    type="date"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Título *
                </label>
                <input
                  type="text"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex: Ótima participação em aula, Lembrete de material..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Descrição *
                </label>
                <textarea
                  rows={3}
                  required
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Descreva os detalhes para a coordenação e família..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleToFamily}
                  onChange={(e) => setVisibleToFamily(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Compartilhar no Portal do Responsável</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl px-5 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Salvando..." : "Salvar Registro"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
