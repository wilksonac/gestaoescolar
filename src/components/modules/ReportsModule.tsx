"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Search,
  Settings2,
  TrendingUp,
  X,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import {
  BimestreOption,
  BIMESTRES,
  DEFAULT_PEDAGOGICAL_CRITERIA,
  normalizeBimestre,
  PedagogicalCriteria,
} from "@/lib/academic";
import type {
  ClassroomPerformanceSummary,
  StudentPerformanceSummary,
} from "@/app/api/schools/[id]/performance/route";
import { StudentReportCardModal } from "@/components/modules/StudentReportCardModal";

type StatusFilter = "todos" | "atencao" | "destaque" | "regular";

function formatScore(val: number | null): string {
  if (val === null) return "—";
  return val.toFixed(1).replace(".", ",");
}

export function ReportsModule() {
  const { role, activeSchool, showToast } = useRole();

  const [bimestre, setBimestre] = useState<BimestreOption>(
    normalizeBimestre(activeSchool.bimestreAtual)
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [criteria, setCriteria] = useState<PedagogicalCriteria>(
    DEFAULT_PEDAGOGICAL_CRITERIA
  );
  const [criteriaModalOpen, setCriteriaModalOpen] = useState<boolean>(false);
  const [criteriaDraft, setCriteriaDraft] = useState<PedagogicalCriteria>(
    DEFAULT_PEDAGOGICAL_CRITERIA
  );
  const [savingCriteria, setSavingCriteria] = useState<boolean>(false);

  const [kpis, setKpis] = useState({
    totalStudents: 0,
    evaluatedStudentsCount: 0,
    schoolAverage: null as number | null,
    overallFrequencyPct: null as number | null,
    attentionCount: 0,
    destaqueCount: 0,
  });
  const [classrooms, setClassrooms] = useState<ClassroomPerformanceSummary[]>([]);
  const [students, setStudents] = useState<StudentPerformanceSummary[]>([]);

  // Filters
  const [classroomFilter, setClassroomFilter] = useState<string>("todas");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Selected student for Report Card modal
  const [selectedStudent, setSelectedStudent] =
    useState<StudentPerformanceSummary | null>(null);

  const loadPerformance = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback") return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/performance?bimestre=${encodeURIComponent(bimestre)}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        showToast("Erro ao carregar", "Não foi possível carregar o relatório de desempenho.");
        return;
      }
      const data = await res.json();
      if (data.criteria) {
        setCriteria(data.criteria);
      }
      setKpis(
        data.kpis ?? {
          totalStudents: 0,
          evaluatedStudentsCount: 0,
          schoolAverage: null,
          overallFrequencyPct: null,
          attentionCount: 0,
          destaqueCount: 0,
        }
      );
      setClassrooms(data.classrooms ?? []);
      setStudents(data.students ?? []);
    } finally {
      setLoading(false);
    }
  }, [activeSchool.id, bimestre, showToast]);

  useEffect(() => {
    loadPerformance();
  }, [loadPerformance]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (classroomFilter !== "todas" && s.classroomId !== classroomFilter) {
        return false;
      }
      if (statusFilter !== "todos" && s.pedagogicalStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.nome.toLowerCase().includes(q) ||
        s.matricula.toLowerCase().includes(q) ||
        (s.classroomName ?? "").toLowerCase().includes(q)
      );
    });
  }, [students, classroomFilter, statusFilter, searchQuery]);

  const openCriteriaModal = () => {
    setCriteriaDraft(criteria);
    setCriteriaModalOpen(true);
  };

  const handleSaveCriteria = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCriteria(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/performance`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ criteria: criteriaDraft }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(
          "Erro ao salvar",
          err.error ?? "Não foi possível salvar os critérios."
        );
        return;
      }
      const json = await res.json();
      if (json.criteria) {
        setCriteria(json.criteria);
      }
      setCriteriaModalOpen(false);
      showToast(
        "Critérios atualizados",
        "A classificação de Destaque e Atenção foi recalculada."
      );
      await loadPerformance();
    } finally {
      setSavingCriteria(false);
    }
  };

  const handleExportPerformanceCsv = () => {
    if (filteredStudents.length === 0) return;
    const header =
      "aluno;matricula;turma;mediaBimestre;frequenciaPct;aulasRegistradas;faltas;situacao";
    const lines = filteredStudents.map((s) =>
      [
        s.nome,
        s.matricula,
        s.classroomName ?? "Sem turma",
        s.bimestreAverage !== null ? s.bimestreAverage.toFixed(1) : "",
        s.totalClasses > 0 ? s.frequencyPct.toFixed(1) : "Sem chamadas",
        s.totalClasses,
        s.absentCount,
        s.pedagogicalStatus,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(";")
    );
    const blob = new Blob(["\uFEFF" + [header, ...lines].join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorio-desempenho-${bimestre.replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 border border-indigo-200">
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Acompanhamento da Direção • {activeSchool.nome}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-2 tracking-tight">
            Relatórios, Notas & Boletins
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Visão consolidada do desempenho acadêmico por turma e por aluno, com alertas automáticos de notas baixas ou faltas e emissão do boletim escolar.
          </p>
        </div>

        {/* Bimestre Switcher + Export Actions */}
        <div className="flex flex-col items-start lg:items-end gap-2 self-start">
          <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-300/80 shadow-2xs">
            {BIMESTRES.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBimestre(b)}
                className={`rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  bimestre === b
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {b}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {role === "direcao" && (
              <button
                type="button"
                onClick={openCriteriaModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 text-xs font-bold text-indigo-800 shadow-2xs cursor-pointer"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Critérios (Destaque / Atenção)
              </button>
            )}
            <button
              type="button"
              onClick={handleExportPerformanceCsv}
              className="rounded-xl bg-white hover:bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs cursor-pointer"
            >
              Exportar Desempenho (CSV)
            </button>
            <a
              href={`/api/schools/${activeSchool.id}/export`}
              className="rounded-xl bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-white shadow-2xs"
            >
              Backup da Escola (JSON • LGPD)
            </a>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Média Geral ({bimestre.replace(" Bimestre", " Bim")})
            </p>
            <TrendingUp className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-950 mt-2">
            {loading ? "..." : formatScore(kpis.schoolAverage)}
          </p>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            {loading
              ? "Carregando..."
              : `${kpis.evaluatedStudentsCount} de ${kpis.totalStudents} ${
                  kpis.totalStudents === 1 ? "aluno" : "alunos"
                } com média`}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Frequência Média
            </p>
            <ClipboardCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-950 mt-2">
            {loading
              ? "..."
              : kpis.overallFrequencyPct !== null
              ? `${kpis.overallFrequencyPct.toFixed(1).replace(".", ",")}%`
              : "—"}
          </p>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            {loading
              ? "Carregando..."
              : kpis.overallFrequencyPct !== null
              ? "Consolidado das chamadas registradas"
              : "Sem chamadas registradas ainda"}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === "atencao" ? "todos" : "atencao"))
          }
          className={`text-left rounded-2xl p-4 shadow-2xs border transition-all cursor-pointer ${
            statusFilter === "atencao"
              ? "bg-rose-50 border-rose-400 ring-2 ring-rose-200"
              : "bg-white border-slate-300/80 hover:border-rose-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
              Alunos em Atenção
            </p>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="text-2xl font-extrabold text-rose-900 mt-2">
            {kpis.attentionCount}
          </p>
          <p className="text-[11px] font-semibold text-rose-700 mt-1">
            Nota &lt; {formatScore(criteria.atencaoNotaMin)} ou frequência &lt;{" "}
            {criteria.atencaoFrequenciaMin}% (clique p/ filtrar)
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === "destaque" ? "todos" : "destaque"))
          }
          className={`text-left rounded-2xl p-4 shadow-2xs border transition-all cursor-pointer ${
            statusFilter === "destaque"
              ? "bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200"
              : "bg-white border-slate-300/80 hover:border-emerald-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Alunos Destaque
            </p>
            <Award className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-900 mt-2">
            {kpis.destaqueCount}
          </p>
          <p className="text-[11px] font-semibold text-emerald-700 mt-1">
            Média ≥ {formatScore(criteria.destaqueNotaMin)} e frequência ≥{" "}
            {criteria.destaqueFrequenciaMin}% (clique p/ filtrar)
          </p>
        </button>
      </div>

      {/* Classroom Performance Cards */}
      {classrooms.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Desempenho por Turma (clique para filtrar)
            </h2>
            {classroomFilter !== "todas" && (
              <button
                type="button"
                onClick={() => setClassroomFilter("todas")}
                className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
              >
                Mostrar todas as turmas
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {classrooms.map((c) => {
              const selected = classroomFilter === c.classroomId;
              return (
                <button
                  key={c.classroomId}
                  type="button"
                  onClick={() =>
                    setClassroomFilter((prev) =>
                      prev === c.classroomId ? "todas" : c.classroomId
                    )
                  }
                  className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer ${
                    selected
                      ? "bg-indigo-50 border-indigo-500 ring-2 ring-indigo-200"
                      : "bg-white border-slate-300/80 hover:border-indigo-300"
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-950 truncate">
                    {c.nome}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {c.studentsCount}{" "}
                    {c.studentsCount === 1 ? "aluno" : "alunos"} • {c.turno}
                  </p>
                  <div className="mt-2.5 flex items-baseline justify-between">
                    <span
                      className={`text-lg font-extrabold ${
                        c.averageGrade === null
                          ? "text-slate-400"
                          : c.averageGrade >= 6
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {formatScore(c.averageGrade)}
                    </span>
                    <span className="text-[11px] font-bold text-slate-600">
                      {c.frequencyPct === null
                        ? "Sem chamadas"
                        : `${c.frequencyPct.toFixed(0)}% freq.`}
                    </span>
                  </div>
                  {c.attentionCount > 0 && (
                    <p className="mt-1 text-[10px] font-bold text-rose-700">
                      {c.attentionCount} em atenção
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar aluno por nome, matrícula ou turma..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "todos", label: "Todos" },
              { id: "atencao", label: "Em Atenção" },
              { id: "destaque", label: "Destaque" },
              { id: "regular", label: "Regular" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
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

      {/* Students Consolidated Table */}
      <div className="rounded-2xl bg-white border border-slate-300/80 shadow-2xs overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Carregando desempenho dos alunos...
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Nenhum aluno encontrado com os filtros selecionados.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">Aluno</th>
                <th className="py-3 px-3">Turma</th>
                <th className="py-3 px-3 text-center">Média ({bimestre.replace(" Bimestre", " Bim")})</th>
                <th className="py-3 px-3 text-center">Frequência</th>
                <th className="py-3 px-3 text-center">Situação</th>
                <th className="py-3 px-4 text-right">Boletim</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredStudents.map((s) => (
                <tr key={s.studentId} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4">
                    <p className="font-extrabold text-slate-950">{s.nome}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {s.matricula} • Resp.: {s.guardianName}
                    </p>
                  </td>
                  <td className="py-3 px-3">
                    <span className="inline-block rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-800">
                      {s.classroomName ?? "Sem turma"}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <span
                      className={`text-base font-extrabold ${
                        s.bimestreAverage === null
                          ? "text-slate-400"
                          : s.bimestreAverage >= 6
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {formatScore(s.bimestreAverage)}
                    </span>
                    {s.lowGradesCount > 0 && (
                      <p className="text-[10px] font-bold text-rose-600">
                        {s.lowGradesCount} disc. &lt; 6,0
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <span
                      className={`font-bold ${
                        s.frequencyPct >= 85
                          ? "text-emerald-700"
                          : s.frequencyPct >= 75
                          ? "text-amber-700"
                          : "text-rose-700"
                      }`}
                    >
                      {s.frequencyPct.toFixed(0)}%
                    </span>
                    <p className="text-[10px] text-slate-500">
                      {s.absentCount} {s.absentCount === 1 ? "falta" : "faltas"}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-center">
                    {s.pedagogicalStatus === "atencao" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold">
                        <AlertTriangle className="h-3 w-3" />
                        Atenção
                      </span>
                    ) : s.pedagogicalStatus === "destaque" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold">
                        <Award className="h-3 w-3" />
                        Destaque
                      </span>
                    ) : s.pedagogicalStatus === "regular" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold">
                        <CheckCircle2 className="h-3 w-3" />
                        Regular
                      </span>
                    ) : (
                      <span className="inline-block rounded-full bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold">
                        Pendente
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedStudent(s)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Ver Boletim</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Report Card Modal */}
      {selectedStudent && (
        <StudentReportCardModal
          schoolId={activeSchool.id}
          schoolName={activeSchool.nome}
          anoLetivo={activeSchool.anoLetivo}
          studentId={selectedStudent.studentId}
          initialData={selectedStudent}
          onClose={() => setSelectedStudent(null)}
        />
      )}

      {/* Pedagogical Criteria Modal */}
      {criteriaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Settings2 className="h-5 w-5 text-indigo-600" />
                <div>
                  <h2 className="text-base font-extrabold text-slate-950">
                    Critérios de Destaque & Atenção
                  </h2>
                  <p className="text-xs text-slate-600">
                    Define automaticamente o selo de cada aluno em Relatórios e Boletins.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCriteriaModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCriteria} className="p-6 space-y-5">
              <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 space-y-3">
                <p className="text-xs font-extrabold uppercase tracking-wider text-rose-800 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Aluno em Atenção (abaixo dos limites)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nota mínima (0 a 10)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="10"
                      value={criteriaDraft.atencaoNotaMin}
                      onChange={(e) =>
                        setCriteriaDraft((prev) => ({
                          ...prev,
                          atencaoNotaMin: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Média ou nota menor que isso entra em Atenção.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Frequência mínima (%)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={criteriaDraft.atencaoFrequenciaMin}
                      onChange={(e) =>
                        setCriteriaDraft((prev) => ({
                          ...prev,
                          atencaoFrequenciaMin: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Frequência menor que isso entra em Atenção.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5" />
                  Aluno Destaque (igual ou acima dos limites)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Média mínima (0 a 10)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="10"
                      value={criteriaDraft.destaqueNotaMin}
                      onChange={(e) =>
                        setCriteriaDraft((prev) => ({
                          ...prev,
                          destaqueNotaMin: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Frequência mínima (%)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={criteriaDraft.destaqueFrequenciaMin}
                      onChange={(e) =>
                        setCriteriaDraft((prev) => ({
                          ...prev,
                          destaqueFrequenciaMin: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={criteriaDraft.exigirTodasDisciplinasDestaque}
                    onChange={(e) =>
                      setCriteriaDraft((prev) => ({
                        ...prev,
                        exigirTodasDisciplinasDestaque: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span className="text-xs font-semibold text-slate-700">
                    Exigir todas as disciplinas da grade avaliadas no bimestre para receber o selo Destaque
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCriteriaDraft(DEFAULT_PEDAGOGICAL_CRITERIA)}
                  className="text-xs font-bold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Restaurar padrão (6,0 / 75% e 8,0 / 90%)
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCriteriaModalOpen(false)}
                    className="rounded-xl px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingCriteria}
                    className="rounded-xl px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
                  >
                    {savingCriteria ? "Salvando..." : "Salvar Critérios"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
