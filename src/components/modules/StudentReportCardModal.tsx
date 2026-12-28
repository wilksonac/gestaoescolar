"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Printer,
  X,
} from "lucide-react";
import { BIMESTRES } from "@/lib/academic";
import type {
  StudentGradeEntry,
  StudentPerformanceSummary,
} from "@/app/api/schools/[id]/performance/route";

interface StudentReportCardModalProps {
  schoolId: string;
  schoolName: string;
  anoLetivo: string;
  studentId: string;
  initialData?: StudentPerformanceSummary | null;
  onClose: () => void;
}

function formatScore(val: number | null | undefined): string {
  if (val === null || val === undefined) return "—";
  return val.toFixed(1).replace(".", ",");
}

export function StudentReportCardModal({
  schoolId,
  schoolName,
  anoLetivo,
  studentId,
  initialData = null,
  onClose,
}: StudentReportCardModalProps) {
  const [data, setData] = useState<StudentPerformanceSummary | null>(initialData);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [detailBimestre, setDetailBimestre] = useState<string>("2º Bimestre");

  useEffect(() => {
    if (initialData && initialData.studentId === studentId) {
      setData(initialData);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetch(
      `/api/schools/${schoolId}/performance?studentId=${encodeURIComponent(studentId)}`,
      { cache: "no-store" }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.students?.[0]) {
          setData(json.students[0]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [schoolId, studentId, initialData]);

  // Organize grades by disciplina -> bimestre -> entry (always includes curriculum subjects)
  const subjectRows = useMemo(() => {
    if (!data) return [];
    const bySubject = new Map<string, Map<string, StudentGradeEntry>>();

    for (const subj of data.curriculumSubjects ?? []) {
      if (subj && !bySubject.has(subj)) {
        bySubject.set(subj, new Map<string, StudentGradeEntry>());
      }
    }

    for (const g of data.grades) {
      const subj = g.disciplina || "Geral";
      const map = bySubject.get(subj) ?? new Map<string, StudentGradeEntry>();
      map.set(g.bimestre, g);
      bySubject.set(subj, map);
    }

    return Array.from(bySubject.entries())
      .sort(([a], [b]) => a.localeCompare(b, "pt-BR"))
      .map(([disciplina, bimMap]) => {
        const medias = BIMESTRES.map((b) => bimMap.get(b)?.media ?? null).filter(
          (v): v is number => v !== null
        );
        const finalAvg =
          medias.length > 0
            ? Math.round(
                (medias.reduce((acc, v) => acc + v, 0) / medias.length) * 10
              ) / 10
            : null;
        return {
          disciplina,
          bimMap,
          finalAvg,
        };
      });
  }, [data]);

  const overallAnnualAverage = useMemo(() => {
    const vals = subjectRows
      .map((r) => r.finalAvg)
      .filter((v): v is number => v !== null);
    if (vals.length === 0) return null;
    return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
  }, [subjectRows]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs print:bg-white print:p-0">
      <div className="report-card-printable w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white border border-slate-300 shadow-2xl">
        {/* Sticky Top Bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-950">
                Boletim Escolar Oficial
              </h2>
              <p className="text-xs text-slate-600">
                {schoolName} • Ano Letivo {anoLetivo}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              aria-label="Fechar boletim"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Carregando boletim do aluno...
            </div>
          ) : !data ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Não foi possível carregar os dados deste aluno.
            </div>
          ) : (
            <>
              {/* Student Identification Header */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                    {schoolName} • Ano Letivo {anoLetivo}
                  </p>
                  <h3 className="text-xl font-extrabold text-slate-950 mt-0.5">
                    {data.nome}
                  </h3>
                  <p className="text-xs font-semibold text-slate-600 mt-1">
                    Matrícula: <span className="font-mono">{data.matricula}</span>{" "}
                    • Turma: <strong>{data.classroomName ?? "Sem turma"}</strong>
                    {data.turno ? ` (${data.turno})` : ""}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Responsável: {data.guardianName} ({data.guardianPhone})
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-center min-w-[96px]">
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      Média Geral
                    </p>
                    <p
                      className={`text-lg font-extrabold mt-0.5 ${
                        overallAnnualAverage === null
                          ? "text-slate-400"
                          : overallAnnualAverage >= 6
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {formatScore(overallAnnualAverage)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-center min-w-[96px]">
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      Frequência
                    </p>
                    <p
                      className={`text-lg font-extrabold mt-0.5 ${
                        data.totalClasses === 0
                          ? "text-slate-400"
                          : data.frequencyPct >= 85
                          ? "text-emerald-700"
                          : data.frequencyPct >= 75
                          ? "text-amber-700"
                          : "text-rose-700"
                      }`}
                    >
                      {data.totalClasses === 0
                        ? "—"
                        : `${data.frequencyPct.toFixed(0)}%`}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-center min-w-[96px]">
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      Faltas
                    </p>
                    <p className="text-lg font-extrabold text-slate-900 mt-0.5">
                      {data.absentCount}
                    </p>
                  </div>
                </div>
              </div>

              {/* Status Banner */}
              <div
                className={`rounded-xl px-4 py-3 border flex items-center gap-2.5 text-xs font-semibold ${
                  data.pedagogicalStatus === "atencao"
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : data.pedagogicalStatus === "destaque"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-indigo-50 border-indigo-200 text-indigo-800"
                }`}
              >
                {data.pedagogicalStatus === "atencao" ? (
                  <>
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Aluno em ponto de atenção pedagógica (nota abaixo de 6,0 ou frequência reduzida). Recomenda-se acompanhamento com coordenação e família.
                    </span>
                  </>
                ) : data.pedagogicalStatus === "destaque" ? (
                  <>
                    <Award className="h-4 w-4 shrink-0" />
                    <span>
                      Desempenho destaque: média igual ou superior a 8,0 e excelente assiduidade.
                    </span>
                  </>
                ) : data.pedagogicalStatus === "pendente" ? (
                  <>
                    <BookOpen className="h-4 w-4 shrink-0" />
                    <span>
                      Aguardando lançamento de notas para o período letivo atual.
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Situação regular — desempenho dentro da média esperada para o período.
                    </span>
                  </>
                )}
              </div>

              {/* 4-Bimestre Report Card Table */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
                  Quadro de Médias por Bimestre
                </h4>
                {subjectRows.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                    Nenhuma nota lançada para este aluno até o momento.
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          <th className="py-2.5 px-4">Disciplina</th>
                          {BIMESTRES.map((b) => (
                            <th key={b} className="py-2.5 px-3 text-center">
                              {b.replace(" Bimestre", " Bim")}
                            </th>
                          ))}
                          <th className="py-2.5 px-3 text-center">Média</th>
                          <th className="py-2.5 px-4 text-center">Situação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {subjectRows.map((row) => (
                          <tr key={row.disciplina} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 font-bold text-slate-900">
                              {row.disciplina === "Geral"
                                ? "Avaliação Geral (Regente)"
                                : row.disciplina}
                            </td>
                            {BIMESTRES.map((b) => {
                              const entry = row.bimMap.get(b);
                              const m = entry?.media ?? null;
                              return (
                                <td
                                  key={b}
                                  className={`py-2.5 px-3 text-center font-semibold ${
                                    m === null
                                      ? "text-slate-400"
                                      : m >= 6
                                      ? "text-slate-900"
                                      : "text-rose-700 font-bold"
                                  }`}
                                >
                                  {formatScore(m)}
                                </td>
                              );
                            })}
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`font-extrabold ${
                                  row.finalAvg === null
                                    ? "text-slate-400"
                                    : row.finalAvg >= 6
                                    ? "text-emerald-700"
                                    : "text-rose-700"
                                }`}
                              >
                                {formatScore(row.finalAvg)}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-center">
                              {row.finalAvg === null ? (
                                <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[11px] font-bold">
                                  Pendente
                                </span>
                              ) : row.finalAvg >= 6 ? (
                                <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold">
                                  Na média
                                </span>
                              ) : (
                                <span className="rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 text-[11px] font-bold">
                                  Atenção
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Detailed Breakdown for Selected Bimestre */}
              {subjectRows.length > 0 && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Detalhamento das Avaliações (Av. 1, Av. 2 e Recuperação)
                    </h4>
                    <div className="flex gap-1 print:hidden">
                      {BIMESTRES.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setDetailBimestre(b)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                            detailBimestre === b
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {b.replace(" Bimestre", " Bim")}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 font-bold uppercase text-slate-600">
                          <th className="py-2 px-4">Disciplina</th>
                          <th className="py-2 px-3 text-center">Av. 1</th>
                          <th className="py-2 px-3 text-center">Av. 2</th>
                          <th className="py-2 px-3 text-center">Rec.</th>
                          <th className="py-2 px-3 text-center">Média</th>
                          <th className="py-2 px-4">Observação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {subjectRows.map((row) => {
                          const entry = row.bimMap.get(detailBimestre);
                          return (
                            <tr key={row.disciplina}>
                              <td className="py-2 px-4 font-bold text-slate-900">
                                {row.disciplina === "Geral"
                                  ? "Avaliação Geral"
                                  : row.disciplina}
                              </td>
                              <td className="py-2 px-3 text-center text-slate-700">
                                {formatScore(entry?.nota1)}
                              </td>
                              <td className="py-2 px-3 text-center text-slate-700">
                                {formatScore(entry?.nota2)}
                              </td>
                              <td className="py-2 px-3 text-center text-amber-700 font-semibold">
                                {formatScore(entry?.recuperacao)}
                              </td>
                              <td className="py-2 px-3 text-center font-extrabold text-slate-950">
                                {formatScore(entry?.media)}
                              </td>
                              <td className="py-2 px-4 text-slate-500">
                                {entry?.observacao || "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
