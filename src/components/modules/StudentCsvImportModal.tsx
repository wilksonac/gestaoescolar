"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";

interface ParsedStudentRow {
  nome: string;
  turma: string;
  dataNascimento: string;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianEmail: string;
}

interface ImportResult {
  importedCount: number;
  skippedCount: number;
  errors: Array<{ row: number; nome: string; reason: string }>;
  generatedCredentials: Array<{
    studentName: string;
    guardianName: string;
    email: string;
    temporaryPassword?: string;
    alreadyExisted: boolean;
  }>;
  activeStudentsCount: number;
}

interface StudentCsvImportModalProps {
  schoolId: string;
  schoolName: string;
  onClose: () => void;
  onImported: (result: ImportResult) => void;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function parseStudentsCsv(text: string): ParsedStudentRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const delimiter = headerLine.includes(";") ? ";" : ",";
  const headers = splitCsvLine(headerLine, delimiter).map(normalizeHeader);

  const colIndex = (candidates: string[]) =>
    headers.findIndex((h) => candidates.includes(h));

  const idxNome = colIndex(["nome", "aluno", "nomedoaluno", "student"]);
  const idxTurma = colIndex(["turma", "sala", "classe", "classroom"]);
  const idxNasc = colIndex(["datanascimento", "nascimento", "dtnascimento"]);
  const idxRespNome = colIndex([
    "guardianname",
    "responsavel",
    "nomeresponsavel",
    "nomedoresponsavel",
  ]);
  const idxRespRel = colIndex(["guardianrelation", "parentesco", "relacao"]);
  const idxRespPhone = colIndex([
    "guardianphone",
    "telefone",
    "whatsapp",
    "celular",
    "telefoneresponsavel",
  ]);
  const idxRespEmail = colIndex([
    "guardianemail",
    "email",
    "emailresponsavel",
  ]);

  const rows: ParsedStudentRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const get = (idx: number) => (idx >= 0 ? (cols[idx] ?? "").trim() : "");
    const nome = get(idxNome >= 0 ? idxNome : 0);
    if (!nome) continue;

    rows.push({
      nome,
      turma: get(idxTurma >= 0 ? idxTurma : 1),
      dataNascimento: get(idxNasc >= 0 ? idxNasc : 2),
      guardianName: get(idxRespNome >= 0 ? idxRespNome : 3),
      guardianRelation: get(idxRespRel >= 0 ? idxRespRel : 4) || "Mãe",
      guardianPhone: get(idxRespPhone >= 0 ? idxRespPhone : 5),
      guardianEmail: get(idxRespEmail >= 0 ? idxRespEmail : 6),
    });
  }
  return rows;
}

export function StudentCsvImportModal({
  schoolId,
  schoolName,
  onClose,
  onImported,
}: StudentCsvImportModalProps) {
  const [rows, setRows] = useState<ParsedStudentRow[]>([]);
  const [fileName, setFileName] = useState<string>("");
  const [createGuardianLogins, setCreateGuardianLogins] = useState<boolean>(true);
  const [importing, setImporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const handleDownloadTemplate = () => {
    const csv = [
      "nome;turma;dataNascimento;responsavel;parentesco;whatsapp;emailResponsavel",
      "Ana Clara Ribeiro;1º Ano A;2019-04-12;Paula Ribeiro;Mãe;(11) 99999-1001;paula.ribeiro@familia.com.br",
      "João Pedro Ribeiro;6º Ano A;2014-08-21;Paula Ribeiro;Mãe;(11) 99999-1001;paula.ribeiro@familia.com.br",
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo-importacao-alunos.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCredentialsCsv = () => {
    if (!result || result.generatedCredentials.length === 0) return;
    const lines = [
      "aluno;responsavel;email;senhaTemporaria;observacao",
      ...result.generatedCredentials.map((c) =>
        [
          c.studentName,
          c.guardianName,
          c.email,
          c.temporaryPassword ?? "",
          c.alreadyExisted ? "Conta já existia (mesma senha)" : "Trocar no 1º acesso",
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(";")
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "credenciais-responsaveis-importados.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    const parsed = parseStudentsCsv(text);
    if (parsed.length === 0) {
      setRows([]);
      setError(
        "Nenhuma linha válida encontrada. Use o modelo CSV com cabeçalho na 1ª linha."
      );
      return;
    }
    setRows(parsed);
  };

  const handleImport = async () => {
    if (rows.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      const res = await fetch(`/api/schools/${schoolId}/students/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, createGuardianLogins }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Erro ao importar alunos.");
        return;
      }
      setResult(data);
      onImported(data);
    } catch {
      setError("Erro de conexão durante a importação.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-300 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <FileSpreadsheet className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-950">
                Importar Alunos em Massa (CSV)
              </h2>
              <p className="text-xs text-slate-600">
                {schoolName} • Compatível com Excel (separador ; ou ,)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Step 1: Download template + upload */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
            <div className="text-xs text-slate-700 space-y-1">
              <p className="font-bold text-slate-900">
                1. Baixe a planilha modelo e preencha os alunos
              </p>
              <p>
                Colunas: <span className="font-mono">nome; turma; dataNascimento; responsavel; parentesco; whatsapp; emailResponsavel</span>
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Baixar Modelo CSV</span>
            </button>
          </div>

          <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center hover:border-indigo-400 hover:bg-indigo-50/30 transition-colors cursor-pointer">
            <Upload className="h-6 w-6 text-indigo-600" />
            <span className="text-sm font-bold text-slate-900">
              {fileName ? `Arquivo selecionado: ${fileName}` : "Clique para selecionar o arquivo .CSV"}
            </span>
            <span className="text-xs text-slate-500">
              Até 500 alunos por importação • As turmas são vinculadas automaticamente pelo nome
            </span>
            <input
              type="file"
              accept=".csv,.txt,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2 text-xs font-semibold text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Preview */}
          {rows.length > 0 && !result && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800">
                  Pré-visualização ({rows.length} aluno{rows.length > 1 ? "s" : ""} pronto{rows.length > 1 ? "s" : ""})
                </p>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createGuardianLogins}
                    onChange={(e) => setCreateGuardianLogins(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Criar login automático para cada responsável</span>
                </label>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 max-h-60">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 font-bold">Aluno</th>
                      <th className="px-3 py-2 font-bold">Turma</th>
                      <th className="px-3 py-2 font-bold">Responsável</th>
                      <th className="px-3 py-2 font-bold">WhatsApp</th>
                      <th className="px-3 py-2 font-bold">E-mail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.slice(0, 20).map((r, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-semibold text-slate-900">{r.nome}</td>
                        <td className="px-3 py-2 text-slate-700">{r.turma || "—"}</td>
                        <td className="px-3 py-2 text-slate-700">{r.guardianName || "—"}</td>
                        <td className="px-3 py-2 text-slate-700">{r.guardianPhone || "—"}</td>
                        <td className="px-3 py-2 text-slate-600">{r.guardianEmail || "Auto"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > 20 && (
                <p className="text-[11px] text-slate-500">
                  Exibindo os primeiros 20 de {rows.length} alunos.
                </p>
              )}
            </div>
          )}

          {/* Result Summary */}
          {result && (
            <div className="space-y-3 rounded-xl bg-emerald-50 border border-emerald-200 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-emerald-950 space-y-1">
                    <p className="font-extrabold text-sm">
                      Importação concluída: {result.importedCount} aluno(s) matriculado(s)
                    </p>
                    {result.skippedCount > 0 && (
                      <p className="text-amber-800 font-semibold">
                        {result.skippedCount} linha(s) ignorada(s) por erro de validação.
                      </p>
                    )}
                  </div>
                </div>
                {result.generatedCredentials.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadCredentialsCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-bold text-white shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar Senhas (.CSV)</span>
                  </button>
                )}
              </div>

              {result.errors.length > 0 && (
                <div className="rounded-lg bg-white border border-amber-200 p-3 max-h-32 overflow-y-auto text-xs space-y-1">
                  {result.errors.map((err, i) => (
                    <p key={i} className="text-amber-900">
                      <strong>Linha {err.row} ({err.nome}):</strong> {err.reason}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {result ? "Fechar" : "Cancelar"}
            </button>
            {!result && (
              <button
                type="button"
                disabled={rows.length === 0 || importing}
                onClick={handleImport}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                {importing
                  ? "Importando..."
                  : `Importar ${rows.length} Aluno${rows.length === 1 ? "" : "s"}`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
