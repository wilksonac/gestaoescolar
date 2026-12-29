"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Layers,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import {
  formatCompetenciaLabel,
  getTodayBrazilIso,
  InvoiceRecord,
  InvoiceStatus,
  PaymentMethod,
  StudentRecord,
} from "@/lib/academic";

function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDateBR(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

const STATUS_STYLES: Record<InvoiceStatus, { label: string; classes: string }> = {
  pago: {
    label: "Pago",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  pendente: {
    label: "A vencer",
    classes: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  atrasado: {
    label: "Em atraso",
    classes: "bg-rose-50 text-rose-700 border-rose-200",
  },
  cancelado: {
    label: "Cancelado",
    classes: "bg-slate-100 text-slate-600 border-slate-300",
  },
};

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: "Pix",
  boleto: "Boleto",
  cartao: "Cartão",
  dinheiro: "Dinheiro",
  transferencia: "Transferência",
};

export function FinanceModule() {
  const { user, activeSchool, showToast } = useRole();

  const [competencia, setCompetencia] = useState<string>("2026-12");
  const [competencias, setCompetencias] = useState<string[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const [kpis, setKpis] = useState({
    totalPrevisto: 0,
    totalRecebido: 0,
    totalAtrasado: 0,
    totalEncargosAtraso: 0,
    totalPendente: 0,
    inadimplenciaPct: 0,
    recebidoPct: 0,
    countTotal: 0,
    countPago: 0,
    countAtrasado: 0,
    countPendente: 0,
  });

  // Filters
  const [statusFilter, setStatusFilter] = useState<InvoiceStatus | "todos">("todos");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Modals
  const [pixModalInvoice, setPixModalInvoice] = useState<InvoiceRecord | null>(null);
  const [payConfirmInvoice, setPayConfirmInvoice] = useState<InvoiceRecord | null>(null);
  const [payConfirmMethod, setPayConfirmMethod] = useState<PaymentMethod>("dinheiro");
  const [payConfirmDate, setPayConfirmDate] = useState<string>(() =>
    getTodayBrazilIso()
  );
  const [receiptInvoice, setReceiptInvoice] = useState<InvoiceRecord | null>(null);
  const [copiedPix, setCopiedPix] = useState<boolean>(false);

  const [batchModalOpen, setBatchModalOpen] = useState<boolean>(false);
  const [batchCompetencia, setBatchCompetencia] = useState<string>("2027-01");
  const [batchVencimento, setBatchVencimento] = useState<string>("2027-01-10");
  const [batchValorFixo, setBatchValorFixo] = useState<string>("");
  const [batchMonthsCount, setBatchMonthsCount] = useState<number>(1);
  const [batchEtapa, setBatchEtapa] = useState<string>("todas");

  const [singleModalOpen, setSingleModalOpen] = useState<boolean>(false);
  const [singleStudentId, setSingleStudentId] = useState<string>("");
  const [singleDescricao, setSingleDescricao] = useState<string>("Taxa de Material Didático");
  const [singleCompetencia, setSingleCompetencia] = useState<string>("2026-12");
  const [singleVencimento, setSingleVencimento] = useState<string>("2026-12-28");
  const [singleValor, setSingleValor] = useState<string>("250");
  const [singleDesconto, setSingleDesconto] = useState<string>("0");

  const loadInvoices = useCallback(
    async (targetComp?: string) => {
      if (!activeSchool.id || activeSchool.id === "fallback") return;
      setLoading(true);
      try {
        const comp = targetComp ?? competencia;
        const [invRes, stuRes] = await Promise.all([
          fetch(
            `/api/schools/${activeSchool.id}/invoices?competencia=${encodeURIComponent(comp)}`,
            { cache: "no-store" }
          ),
          fetch(`/api/schools/${activeSchool.id}/students`, { cache: "no-store" }),
        ]);

        if (invRes.ok) {
          const data = await invRes.json();
          setInvoices(data.invoices ?? []);
          setCompetencias(data.competencias ?? []);
          if (data.competencia && data.competencia !== comp) {
            setCompetencia(data.competencia);
          }
          if (data.kpis) {
            setKpis(data.kpis);
          }
        }
        if (stuRes.ok) {
          const sData = await stuRes.json();
          const activeList: StudentRecord[] = (sData.students ?? []).filter(
            (s: StudentRecord) => s.status === "ativo"
          );
          setStudents(activeList);
          setSingleStudentId((prev) => prev || activeList[0]?.id || "");
        }
      } catch (err) {
        console.error("Failed to load invoices:", err);
        showToast("Erro ao carregar", "Não foi possível carregar o financeiro.");
      } finally {
        setLoading(false);
      }
    },
    [activeSchool.id, competencia, showToast]
  );

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== "todos" && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.studentName.toLowerCase().includes(q) ||
        inv.financialGuardianName.toLowerCase().includes(q) ||
        (inv.classroomName ?? "").toLowerCase().includes(q) ||
        inv.descricao.toLowerCase().includes(q)
      );
    });
  }, [invoices, statusFilter, searchQuery]);

  const markAsPaid = async (
    inv: InvoiceRecord,
    method: PaymentMethod = "dinheiro",
    pagoEm?: string
  ) => {
    setSaving(true);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/invoices/${inv.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "pago",
            formaPagamento: method,
            ...(pagoEm ? { pagoEm } : {}),
          }),
        }
      );
      if (!res.ok) {
        showToast("Erro ao dar baixa", "Não foi possível confirmar o pagamento.");
        return;
      }
      showToast(
        "Pagamento confirmado",
        `${inv.studentName} — ${formatBRL(
          inv.status === "atrasado" && inv.valorAtualizado
            ? inv.valorAtualizado
            : inv.valorFinal
        )} recebido via ${PAYMENT_LABELS[method]}.`
      );
      setPixModalInvoice(null);
      await loadInvoices();
    } finally {
      setSaving(false);
    }
  };

  const reopenInvoice = async (inv: InvoiceRecord) => {
    if (
      !window.confirm(
        `Confirmar estorno da cobrança "${inv.descricao}" de ${inv.studentName}? Ela voltará para em aberto e o estorno ficará registrado.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/invoices/${inv.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "pendente" }),
        }
      );
      if (!res.ok) {
        showToast("Erro ao estornar", "Não foi possível reabrir a cobrança.");
        return;
      }
      showToast("Cobrança reaberta", `${inv.studentName} voltou para "A vencer".`);
      await loadInvoices();
    } finally {
      setSaving(false);
    }
  };

  const deleteInvoice = async (inv: InvoiceRecord) => {
    if (!window.confirm(`Excluir a cobrança "${inv.descricao}" de ${inv.studentName}?`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/invoices/${inv.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        showToast("Erro ao excluir", "Não foi possível excluir a cobrança.");
        return;
      }
      showToast("Cobrança removida", `${inv.descricao} foi excluída.`);
      await loadInvoices();
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPix = async (payload: string) => {
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedPix(true);
      showToast("Pix copiado", "Código Pix Copia e Cola copiado para a área de transferência.");
      setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      showToast("Copie manualmente", "Selecione o código abaixo para copiar.");
    }
  };

  const handleGenerateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/invoices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "batch",
          competencia: batchCompetencia,
          vencimento: batchVencimento,
          valorFixo: batchValorFixo.trim() ? Number(batchValorFixo) : null,
          monthsCount: batchMonthsCount,
          etapa: batchEtapa === "todas" ? null : batchEtapa,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("Erro ao gerar lote", data.error ?? "Tente novamente.");
        return;
      }
      setBatchModalOpen(false);
      if (data.createdCount === 0) {
        showToast("Lote já existente", data.message ?? "Nenhuma nova cobrança gerada.");
      } else {
        showToast(
          "Mensalidades geradas",
          `${data.createdCount} cobranças com Pix criadas para ${formatCompetenciaLabel(batchCompetencia)}.`
        );
        setCompetencia(batchCompetencia);
        await loadInvoices(batchCompetencia);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleStudentId || !singleDescricao.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/invoices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: singleStudentId,
          descricao: singleDescricao.trim(),
          competencia: singleCompetencia,
          vencimento: singleVencimento,
          valor: Number(singleValor),
          desconto: Number(singleDesconto) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("Erro ao criar cobrança", data.error ?? "Tente novamente.");
        return;
      }
      setSingleModalOpen(false);
      showToast("Cobrança criada", `${singleDescricao.trim()} gerada com Pix.`);
      setCompetencia(singleCompetencia);
      await loadInvoices(singleCompetencia);
    } finally {
      setSaving(false);
    }
  };

  const overdueByClassroom = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const inv of invoices) {
      if (inv.status !== "atrasado") continue;
      const room = inv.classroomName ?? "Sem turma";
      const prev = map.get(room) ?? { count: 0, total: 0 };
      prev.count += 1;
      prev.total += inv.valorAtualizado ?? inv.valorFinal;
      map.set(room, prev);
    }
    return Array.from(map.entries())
      .map(([turma, stats]) => ({ turma, ...stats }))
      .sort((a, b) => b.total - a.total);
  }, [invoices]);

  const handleExportFinanceCsv = () => {
    if (filteredInvoices.length === 0) {
      showToast("Nada para exportar", "Não há cobranças no filtro atual.");
      return;
    }
    const header =
      "aluno;matricula;turma;responsavelFinanceiro;competencia;descricao;vencimento;status;valorOriginal;valorAtualizado;formaPagamento;pagoEm";
    const lines = filteredInvoices.map((inv) =>
      [
        inv.studentName,
        inv.studentMatricula,
        inv.classroomName ?? "",
        inv.financialGuardianName,
        inv.competencia,
        inv.descricao,
        inv.vencimento,
        inv.status,
        inv.valorFinal.toFixed(2),
        (inv.valorAtualizado ?? inv.valorFinal).toFixed(2),
        inv.formaPagamento ?? "",
        inv.pagoEm ?? "",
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
    a.download = `financeiro-${competencia}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
            <Wallet className="h-3.5 w-3.5" />
            <span>Financeiro & Pix • {activeSchool.nome}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-2 tracking-tight">
            Mensalidades & Cobrança Pix
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Gere mensalidades em lote/carnê, acompanhe a inadimplência por turma e competência com multa/juros automáticos, dê baixa segura e exporte relatórios.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportFinanceCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 border border-slate-300 hover:bg-slate-50 shadow-2xs cursor-pointer"
          >
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setBatchModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-800 border border-slate-300 hover:bg-slate-50 shadow-2xs cursor-pointer"
          >
            <Layers className="h-4 w-4 text-emerald-600" />
            <span>Gerar Lote / Carnê</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSingleCompetencia(competencia === "todas" ? "2026-12" : competencia);
              setSingleModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Cobrança</span>
          </button>
        </div>
      </div>

      {/* Competência Selector */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">
          Competência:
        </span>
        {competencias.map((comp) => (
          <button
            key={comp}
            type="button"
            onClick={() => setCompetencia(comp)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition-colors cursor-pointer ${
              competencia === comp
                ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
            }`}
          >
            {formatCompetenciaLabel(comp)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCompetencia("todas")}
          className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition-colors cursor-pointer ${
            competencia === "todas"
              ? "bg-slate-900 text-white border-slate-900 shadow-xs"
              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
          }`}
        >
          Todos os meses
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Previsto no Período
            </p>
            <Wallet className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-950 mt-2">
            {formatBRL(kpis.totalPrevisto)}
          </p>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            {kpis.countTotal} cobranças ativas
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Recebido
            </p>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-800 mt-2">
            {formatBRL(kpis.totalRecebido)}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full"
                style={{ width: `${Math.min(100, kpis.recebidoPct)}%` }}
              />
            </div>
            <span className="text-[11px] font-bold text-emerald-700">
              {kpis.recebidoPct.toFixed(1).replace(".", ",")}%
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === "atrasado" ? "todos" : "atrasado"))
          }
          className={`text-left rounded-2xl p-4 shadow-2xs border transition-all cursor-pointer ${
            statusFilter === "atrasado"
              ? "bg-rose-50 border-rose-400 ring-2 ring-rose-200"
              : "bg-white border-slate-300/80 hover:border-rose-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
              Inadimplência / Atraso
            </p>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="text-2xl font-extrabold text-rose-900 mt-2">
            {formatBRL(kpis.totalAtrasado)}
          </p>
          <p className="text-[11px] font-semibold text-rose-700 mt-1">
            {kpis.inadimplenciaPct.toFixed(1).replace(".", ",")}% • {kpis.countAtrasado}{" "}
            {kpis.countAtrasado === 1 ? "cobrança" : "cobranças"}
            {(kpis.totalEncargosAtraso ?? 0) > 0
              ? ` (inclui ${formatBRL(kpis.totalEncargosAtraso)} multa/juros)`
              : ""}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === "pendente" ? "todos" : "pendente"))
          }
          className={`text-left rounded-2xl p-4 shadow-2xs border transition-all cursor-pointer ${
            statusFilter === "pendente"
              ? "bg-indigo-50 border-indigo-400 ring-2 ring-indigo-200"
              : "bg-white border-slate-300/80 hover:border-indigo-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
              A Vencer (Pendente)
            </p>
            <Clock className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-extrabold text-indigo-950 mt-2">
            {formatBRL(kpis.totalPendente)}
          </p>
          <p className="text-[11px] font-semibold text-indigo-700 mt-1">
            {kpis.countPendente}{" "}
            {kpis.countPendente === 1 ? "cobrança" : "cobranças"} em aberto
          </p>
        </button>
      </div>

      {/* Compliance note */}
      <div className="rounded-xl bg-slate-100 border border-slate-300/70 px-4 py-2.5 flex items-center gap-2.5 text-xs text-slate-700">
        <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
        <span>
          <strong>Conformidade Lei 9.870/99:</strong> Cobranças em atraso geram apenas lembretes amigáveis ao responsável financeiro — sem qualquer bloqueio pedagógico, de provas ou de boletim ao aluno.
        </span>
      </div>

      {/* Inadimplência por Turma (P3-3) */}
      {overdueByClassroom.length > 0 && (
        <div className="rounded-2xl bg-rose-50/60 border border-rose-200 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold uppercase tracking-wider text-rose-900">
              Inadimplência por Turma ({overdueByClassroom.length}{" "}
              {overdueByClassroom.length === 1 ? "turma" : "turmas"} com atraso)
            </p>
            <span className="text-[11px] font-semibold text-rose-700">
              Valores atualizados com multa (2%) e juros (1%/mês)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {overdueByClassroom.map((row) => (
              <div
                key={row.turma}
                className="rounded-xl bg-white border border-rose-200 px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">
                    {row.turma}
                  </p>
                  <p className="text-[11px] text-rose-700 font-semibold">
                    {row.count} {row.count === 1 ? "cobrança" : "cobranças"}
                  </p>
                </div>
                <span className="text-xs font-extrabold text-rose-800 shrink-0">
                  {formatBRL(row.total)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por aluno, responsável financeiro, turma ou descrição..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "todos", label: "Todos" },
              { id: "atrasado", label: "Em atraso" },
              { id: "pendente", label: "A vencer" },
              { id: "pago", label: "Pagos" },
              { id: "cancelado", label: "Cancelados" },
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

      {/* Invoices Table */}
      <div className="rounded-2xl bg-white border border-slate-300/80 shadow-2xs overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Carregando cobranças...
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Nenhuma cobrança encontrada para os filtros selecionados.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">Aluno / Turma</th>
                <th className="py-3 px-3">Responsável Financeiro</th>
                <th className="py-3 px-3">Descrição / Vencimento</th>
                <th className="py-3 px-3 text-right">Valor</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredInvoices.map((inv) => {
                const st = STATUS_STYLES[inv.status];
                return (
                  <tr
                    key={inv.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <p className="font-extrabold text-slate-950">
                        {inv.studentName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {inv.classroomName ?? "Sem turma"} •{" "}
                        <span className="font-mono">{inv.studentMatricula}</span>
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="text-xs font-bold text-slate-900">
                        {inv.financialGuardianName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {inv.financialGuardianPhone}
                        {inv.financialGuardianCpf
                          ? ` • CPF ${inv.financialGuardianCpf}`
                          : ""}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="text-xs font-bold text-slate-900">
                        {inv.descricao}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Venc.: <strong>{formatDateBR(inv.vencimento)}</strong>
                        {inv.pagoEm ? ` • Pago em ${formatDateBR(inv.pagoEm)}` : ""}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <p className="font-extrabold text-slate-950">
                        {formatBRL(
                          inv.status === "atrasado" && inv.valorAtualizado
                            ? inv.valorAtualizado
                            : inv.valorFinal
                        )}
                      </p>
                      {inv.status === "atrasado" && (inv.daysOverdue ?? 0) > 0 && (
                        <p className="text-[10px] font-bold text-rose-700">
                          {inv.daysOverdue}d atraso • orig. {formatBRL(inv.valorFinal)}
                        </p>
                      )}
                      {inv.desconto > 0 && (
                        <p className="text-[10px] font-semibold text-emerald-700">
                          Desc. -{formatBRL(inv.desconto)}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${st.classes}`}
                      >
                        {st.label}
                      </span>
                      {inv.formaPagamento && (
                        <p className="text-[10px] font-semibold text-slate-500 mt-0.5">
                          via {PAYMENT_LABELS[inv.formaPagamento]}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {inv.status !== "pago" && inv.status !== "cancelado" && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setCopiedPix(false);
                                setPixModalInvoice(inv);
                              }}
                              title="Ver código Pix Copia e Cola"
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              <span>Pix</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPayConfirmMethod("dinheiro");
                                setPayConfirmInvoice(inv);
                              }}
                              disabled={saving}
                              title="Dar baixa como pago"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Baixar</span>
                            </button>
                          </>
                        )}
                        {inv.status === "pago" && (
                          <>
                            <button
                              type="button"
                              onClick={() => setReceiptInvoice(inv)}
                              title="Emitir recibo / comprovante em PDF"
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                            >
                              <span>Recibo</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => reopenInvoice(inv)}
                              disabled={saving}
                              title="Estornar / Reabrir cobrança"
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Reabrir</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteInvoice(inv)}
                          disabled={saving}
                          title="Excluir cobrança"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer disabled:opacity-50"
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
        )}
      </div>

      {/* MODAL: PIX COPIA E COLA */}
      {pixModalInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <QrCode className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-950">
                    Pix Copia e Cola
                  </h2>
                  <p className="text-xs text-slate-600">
                    {pixModalInvoice.descricao} • {pixModalInvoice.studentName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPixModalInvoice(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-600">
                    Responsável: <strong>{pixModalInvoice.financialGuardianName}</strong>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Vencimento: {formatDateBR(pixModalInvoice.vencimento)}
                  </p>
                </div>
                <p className="text-xl font-extrabold text-emerald-700">
                  {formatBRL(pixModalInvoice.valorFinal)}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Código Pix (BR Code)
                </label>
                <div className="rounded-xl bg-slate-900 text-emerald-300 font-mono text-[11px] p-3.5 break-all leading-relaxed">
                  {pixModalInvoice.pixCopiaECola}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopyPix(pixModalInvoice.pixCopiaECola ?? "")
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-xs font-bold cursor-pointer"
                >
                  {copiedPix ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copiar código Pix</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => markAsPaid(pixModalInvoice, "pix")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Confirmar Pagamento via Pix</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: GERAR MENSALIDADES EM LOTE */}
      {batchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">
                  Gerar Mensalidades em Lote
                </h2>
                <p className="text-xs text-slate-600">
                  Cria cobranças com Pix para todos os alunos ativos sem boleto no mês.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleGenerateBatch} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Competência (Mês/Ano) *
                </label>
                <input
                  type="month"
                  required
                  value={batchCompetencia}
                  onChange={(e) => {
                    setBatchCompetencia(e.target.value);
                    if (e.target.value) {
                      setBatchVencimento(`${e.target.value}-10`);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Data de Vencimento *
                </label>
                <input
                  type="date"
                  required
                  value={batchVencimento}
                  onChange={(e) => setBatchVencimento(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Parcelas (Carnê)
                  </label>
                  <select
                    value={batchMonthsCount}
                    onChange={(e) => setBatchMonthsCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value={1}>1 mês (avulso)</option>
                    <option value={3}>3 meses (trimestral)</option>
                    <option value={6}>6 meses (semestral)</option>
                    <option value={12}>12 meses (carnê anual)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Etapa de ensino
                  </label>
                  <select
                    value={batchEtapa}
                    onChange={(e) => setBatchEtapa(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="todas">Todas as etapas</option>
                    <option value="infantil">Educação Infantil</option>
                    <option value="fund1">Fundamental I (1º–5º)</option>
                    <option value="fund2">Fundamental II (6º–9º)</option>
                    <option value="medio">Ensino Médio</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Valor fixo opcional (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={batchValorFixo}
                  onChange={(e) => setBatchValorFixo(e.target.value)}
                  placeholder="Deixe vazio para usar o valor padrão por etapa"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Padrão automático: Infantil R$ 650 • Fund. I R$ 690 • Fund. II R$ 750 • Médio R$ 860.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setBatchModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl px-5 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Gerando..." : "Gerar Lote"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRMAR BAIXA DE PAGAMENTO */}
      {payConfirmInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <div>
                <h2 className="text-sm font-extrabold text-slate-950">
                  Confirmar Recebimento
                </h2>
                <p className="text-[11px] text-slate-600">
                  {payConfirmInvoice.studentName} • {payConfirmInvoice.descricao}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayConfirmInvoice(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">Valor original:</span>
                  <span className="font-bold text-slate-900">
                    {formatBRL(payConfirmInvoice.valorFinal)}
                  </span>
                </div>
                {payConfirmInvoice.status === "atrasado" &&
                  (payConfirmInvoice.daysOverdue ?? 0) > 0 && (
                    <>
                      <div className="flex justify-between text-rose-700">
                        <span>
                          Multa (2%) + Juros ({payConfirmInvoice.daysOverdue}d):
                        </span>
                        <span className="font-bold">
                          +{" "}
                          {formatBRL(
                            (payConfirmInvoice.multa ?? 0) +
                              (payConfirmInvoice.juros ?? 0)
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-slate-200 text-sm">
                        <span className="font-extrabold text-slate-900">
                          Total atualizado:
                        </span>
                        <span className="font-extrabold text-emerald-700">
                          {formatBRL(
                            payConfirmInvoice.valorAtualizado ??
                              payConfirmInvoice.valorFinal
                          )}
                        </span>
                      </div>
                    </>
                  )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Data do pagamento *
                </label>
                <input
                  type="date"
                  max={getTodayBrazilIso()}
                  value={payConfirmDate}
                  onChange={(e) => setPayConfirmDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Forma de pagamento recebida *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      "dinheiro",
                      "pix",
                      "cartao",
                      "boleto",
                      "transferencia",
                    ] as PaymentMethod[]
                  ).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPayConfirmMethod(method)}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        payConfirmMethod === method
                          ? "border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-600/20"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {PAYMENT_LABELS[method]}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-slate-600 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                Baixa registrada por <strong>{user?.nome ?? "Gestão"}</strong>. Caso necessário, você poderá estornar/reabrir posteriormente com registro de auditoria.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPayConfirmInvoice(null)}
                  className="rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    const todayIso = getTodayBrazilIso();
                    if (!payConfirmDate || payConfirmDate > todayIso) {
                      showToast(
                        "Data inválida",
                        "A data do pagamento não pode ser futura."
                      );
                      return;
                    }
                    const target = payConfirmInvoice;
                    setPayConfirmInvoice(null);
                    await markAsPaid(target, payConfirmMethod, payConfirmDate);
                  }}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  Confirmar Baixa
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RECIBO / COMPROVANTE IMPRIMÍVEL */}
      {receiptInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs print:bg-white print:p-0">
          <div className="report-card-printable w-full max-w-lg rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-slate-50 border-b border-slate-200 print:hidden">
              <h2 className="text-sm font-extrabold text-slate-950">
                Recibo de Pagamento
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptInvoice(null)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <p className="text-[10px] font-bold uppercase text-indigo-700">
                    Comprovante Oficial de Quitação
                  </p>
                  <p className="text-base font-extrabold text-slate-950">
                    {activeSchool.nome}
                  </p>
                </div>
                <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-extrabold text-emerald-700">
                  PAGO
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-500">Recibo nº</p>
                  <p className="font-mono font-bold text-slate-900">
                    #REC-{receiptInvoice.id.slice(-6).toUpperCase()}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-500">Data do Pagamento</p>
                  <p className="font-bold text-slate-900">{formatDateBR(receiptInvoice.pagoEm)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-500">Aluno</p>
                  <p className="font-bold text-slate-900">{receiptInvoice.studentName}</p>
                  <p className="text-[11px] text-slate-500">
                    {receiptInvoice.classroomName ?? "Sem turma"} • Mat. {receiptInvoice.studentMatricula}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-500">Responsável</p>
                  <p className="font-bold text-slate-900">{receiptInvoice.financialGuardianName}</p>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">Referência:</span>
                  <span className="font-bold text-slate-900">{receiptInvoice.descricao}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Forma de pagamento:</span>
                  <span className="font-bold text-slate-900 uppercase">
                    {receiptInvoice.formaPagamento
                      ? PAYMENT_LABELS[receiptInvoice.formaPagamento]
                      : "Pix"}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm">
                  <span className="font-extrabold text-slate-900">Valor Pago:</span>
                  <span className="font-extrabold text-emerald-700">
                    {formatBRL(receiptInvoice.valorFinal)}
                  </span>
                </div>
              </div>
              {receiptInvoice.observacao && (
                <p className="text-[11px] text-slate-500">{receiptInvoice.observacao}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NOVA COBRANÇA AVULSA */}
      {singleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">
                  Nova Cobrança Avulsa
                </h2>
                <p className="text-xs text-slate-600">
                  Crie cobranças de material, passeio, rematrícula ou mensalidade individual.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSingleModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSingle} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Aluno *
                </label>
                <select
                  required
                  value={singleStudentId}
                  onChange={(e) => setSingleStudentId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome} ({s.classroom?.nome ?? "Sem turma"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Descrição *
                </label>
                <input
                  type="text"
                  required
                  value={singleDescricao}
                  onChange={(e) => setSingleDescricao(e.target.value)}
                  placeholder="Ex: Passeio Cultural, Material Didático..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Competência *
                  </label>
                  <input
                    type="month"
                    required
                    value={singleCompetencia}
                    onChange={(e) => setSingleCompetencia(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Vencimento *
                  </label>
                  <input
                    type="date"
                    required
                    value={singleVencimento}
                    onChange={(e) => setSingleVencimento(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Valor (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={singleValor}
                    onChange={(e) => setSingleValor(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Desconto (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={singleDesconto}
                    onChange={(e) => setSingleDesconto(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSingleModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl px-5 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Salvando..." : "Gerar Cobrança"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
