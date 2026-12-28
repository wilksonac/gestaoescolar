"use client";

import React, { useState } from "react";
import { FileText, Printer, X } from "lucide-react";
import { StudentRecord } from "@/lib/academic";

interface StudentDeclarationsModalProps {
  schoolName: string;
  schoolCity: string;
  anoLetivo: string;
  student: StudentRecord;
  issuerName: string;
  onClose: () => void;
}

type DeclarationKind = "matricula" | "frequencia";

function formatDateLongBR(): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(new Date());
  } catch {
    return new Date().toLocaleDateString("pt-BR");
  }
}

export function StudentDeclarationsModal({
  schoolName,
  schoolCity,
  anoLetivo,
  student,
  issuerName,
  onClose,
}: StudentDeclarationsModalProps) {
  const [kind, setKind] = useState<DeclarationKind>("matricula");
  const todayLong = formatDateLongBR();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs print:bg-white print:p-0">
      <div className="report-card-printable w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white border border-slate-300 shadow-2xl">
        {/* Top bar (hidden on print) */}
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 px-5 py-4 bg-slate-50 border-b border-slate-200 print:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-950">
                Emissão de Declarações Oficiais
              </h2>
              <p className="text-[11px] text-slate-600">{student.nome}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-200/80 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setKind("matricula")}
                className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                  kind === "matricula"
                    ? "bg-white text-indigo-700 shadow-2xs"
                    : "text-slate-600"
                }`}
              >
                Matrícula
              </button>
              <button
                type="button"
                onClick={() => setKind("frequencia")}
                className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                  kind === "frequencia"
                    ? "bg-white text-indigo-700 shadow-2xs"
                    : "text-slate-600"
                }`}
              >
                Frequência
              </button>
            </div>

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
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Official Document */}
        <div className="p-8 sm:p-10 space-y-8 text-slate-900">
          <div className="text-center border-b-2 border-slate-900 pb-5 space-y-1">
            <p className="text-lg font-extrabold uppercase tracking-wide">
              {schoolName}
            </p>
            <p className="text-xs text-slate-600">{schoolCity}</p>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500 pt-2">
              Secretaria Escolar • Ano Letivo {anoLetivo}
            </p>
          </div>

          <h1 className="text-center text-base font-extrabold uppercase tracking-wider underline underline-offset-4">
            {kind === "matricula"
              ? "Declaração de Matrícula"
              : "Declaração de Frequência Escolar"}
          </h1>

          <div className="text-sm leading-relaxed text-justify space-y-4">
            {kind === "matricula" ? (
              <p>
                Declaramos, para os devidos fins que se fizerem necessários, que o(a)
                aluno(a) <strong>{student.nome}</strong>, portador(a) da matrícula nº{" "}
                <strong className="font-mono">{student.matricula}</strong>
                {student.dataNascimento
                  ? `, nascido(a) em ${student.dataNascimento
                      .split("-")
                      .reverse()
                      .join("/")}`
                  : ""}
                , sob responsabilidade de <strong>{student.guardianName}</strong>,
                encontra-se regularmente matriculado(a) nesta instituição de ensino no
                ano letivo de <strong>{anoLetivo}</strong>, cursando a turma{" "}
                <strong>{student.classroom?.nome ?? "a definir"}</strong>
                {student.classroom?.turno
                  ? ` — turno ${student.classroom.turno}`
                  : ""}
                .
              </p>
            ) : (
              <p>
                Declaramos, para os devidos fins, que o(a) aluno(a){" "}
                <strong>{student.nome}</strong>, matrícula nº{" "}
                <strong className="font-mono">{student.matricula}</strong>,
                regularmente matriculado(a) na turma{" "}
                <strong>{student.classroom?.nome ?? "a definir"}</strong>
                {student.classroom?.turno
                  ? ` (turno ${student.classroom.turno})`
                  : ""}{" "}
                no ano letivo de <strong>{anoLetivo}</strong>, encontra-se frequentando
                regularmente as atividades escolares ministradas por esta instituição.
              </p>
            )}

            <p>
              Por ser expressão da verdade, firmamos a presente declaração para que
              produza seus efeitos legais.
            </p>
          </div>

          <p className="text-sm text-right pt-4">
            {schoolCity.split("•")[0].trim()}, {todayLong}.
          </p>

          <div className="pt-12 flex flex-col items-center">
            <div className="w-64 border-t border-slate-700 pt-2 text-center">
              <p className="text-xs font-bold text-slate-900">{issuerName}</p>
              <p className="text-[11px] text-slate-600">
                Secretaria Escolar / Direção • {schoolName}
              </p>
            </div>
          </div>

          <p className="text-[10px] text-slate-400 text-center pt-6 border-t border-slate-200">
            Documento emitido eletronicamente pelo sistema oficial de {schoolName}.
          </p>
        </div>
      </div>
    </div>
  );
}
