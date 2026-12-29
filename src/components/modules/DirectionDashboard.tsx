"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { PLAN_PRESETS } from "@/lib/modules";
import { useRole } from "@/context/RoleContext";
import { ModuleId } from "@/types/school";

interface DashboardData {
  kpis: {
    activeStudentsCount: number;
    studentLimit: number;
    classroomsCount: number;
    teachersCount: number;
    occupancyPct: number;
    latestCompetencia: string;
    latestRecebido: number;
    latestPrevisto: number;
    latestRecebidoPct: number;
    latestAtrasado: number;
    latestEncargosAtraso?: number;
    latestInadimplenciaPct: number;
    overdueCount: number;
    overallFrequencyPct: number | null;
  };
  monthlyRevenue: {
    competencia: string;
    month: string;
    recebido: number;
    pendente: number;
    inadimplenciaPct: number;
  }[];
  whatsapp: {
    quota: number;
    used: number;
    readRatePct: number;
    costBRL: number;
    queueCount: number;
  };
  delinquencyList: {
    id: string;
    responsavel: string;
    aluno: string;
    turma: string;
    valor: number;
    vencimento: string;
    status: string;
    alreadySentWhatsapp: boolean;
    telefone: string;
  }[];
  pendingActions: {
    id: string;
    titulo: string;
    detalhe: string;
    ctaLabel: string;
    targetModule: ModuleId;
  }[];
  recentAnnouncements: {
    id: string;
    titulo: string;
    publico: string;
    tipo: string;
    urgente: boolean;
    lidos: number;
    totalDestinatarios: number;
    pctLido: number;
  }[];
  upcomingEvents: {
    id: string;
    titulo: string;
    data: string;
    diaMes: string;
    mesAbrev: string;
    tipo: string;
    detalhe: string;
  }[];
  classroomsSummary: {
    id: string;
    nome: string;
    turno: string;
    alunos: number;
    capacidade: number;
    frequencia: number | null;
    docente: string;
  }[];
}

const EVENT_TYPE_STYLES: Record<string, string> = {
  pedagogico: "bg-indigo-50 text-indigo-700 border-indigo-100",
  financeiro: "bg-emerald-50 text-emerald-700 border-emerald-100",
  reuniao: "bg-amber-50 text-amber-700 border-amber-100",
  evento: "bg-sky-50 text-sky-700 border-sky-100",
  feriado: "bg-rose-50 text-rose-700 border-rose-100",
};

function formatCurrency(value: number) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

function formatDateBR(iso: string) {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function DirectionDashboard() {
  const { setActiveModule, showToast, activeSchool, hasFeature } = useRole();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sendingBatch, setSendingBatch] = useState<boolean>(false);

  const hasFinanceiro = hasFeature("financeiro");
  const hasWhatsapp = hasFeature("whatsapp");
  const hasComunicados = hasFeature("comunicados");
  const hasCalendario = hasFeature("calendario");
  const hasRelatorios = hasFeature("relatorios");
  const hasProfessores = hasFeature("professores");

  const currentPresetName =
    PLAN_PRESETS.find((p) => p.id === activeSchool.planPreset)?.name ??
    "Personalizado";

  const loadDashboard = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback") return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/dashboard`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setError("Não foi possível carregar os indicadores desta escola.");
        return;
      }
      const json: DashboardData = await res.json();
      setData(json);
    } catch (err) {
      console.error("Dashboard load error:", err);
      setError("Erro de conexão ao buscar indicadores.");
    } finally {
      setLoading(false);
    }
  }, [activeSchool.id]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleSendSinglePix = async (
    invoiceId: string,
    responsavel: string,
    valor: number
  ) => {
    setSendingId(invoiceId);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_one", invoiceId }),
      });
      if (!res.ok) {
        showToast("Erro ao enviar Pix", "Tente novamente em Avisos WhatsApp.");
        return;
      }
      showToast(
        `Lembrete Pix enviado para ${responsavel}`,
        `2ª via de ${formatCurrency(valor)} registrada no histórico do WhatsApp.`
      );
      await loadDashboard();
    } finally {
      setSendingId(null);
    }
  };

  const handleBatchPreventiveReminder = async () => {
    setSendingBatch(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_batch" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("Erro no disparo", json.error ?? "Tente novamente.");
        return;
      }
      showToast(
        `Avisos WhatsApp disparados (${json.sentCount ?? 0} cobranças)`,
        "Mensagens com Pix Copia e Cola gravadas no histórico da escola."
      );
      await loadDashboard();
    } finally {
      setSendingBatch(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-20 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-36 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl bg-white border border-rose-200 p-8 text-center space-y-3">
        <AlertCircle className="h-8 w-8 text-rose-600 mx-auto" />
        <p className="text-sm font-bold text-slate-900">
          {error ?? "Nenhum dado disponível."}
        </p>
        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Tentar novamente</span>
        </button>
      </div>
    );
  }

  const visiblePendingActions = data.pendingActions.filter((action) => {
    if (action.targetModule === "whatsapp" && !hasWhatsapp) return false;
    if (action.targetModule === "financeiro" && !hasFinanceiro) return false;
    if (action.targetModule === "relatorios" && !hasRelatorios) return false;
    if (action.targetModule === "professores" && !hasProfessores) return false;
    if (action.targetModule === "comunicados" && !hasComunicados) return false;
    return true;
  });

  const maxMonthlyTotal = Math.max(
    1,
    ...data.monthlyRevenue.map((item) => item.recebido + item.pendente)
  );

  const whatsappPercent =
    data.whatsapp.quota > 0
      ? Math.min(
          100,
          Math.round((data.whatsapp.used / data.whatsapp.quota) * 100)
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 border border-indigo-200">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              <span>
                Plano ativo: {currentPresetName} (
                {activeSchool.enabledModules.length} módulos)
              </span>
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-2 tracking-tight">
            Visão Geral — {activeSchool.nome}
          </h1>
          <p className="text-sm text-slate-700 mt-1">
            {hasFinanceiro
              ? "Indicadores reais consolidados do banco: alunos, caixa, inadimplência, frequência e comunicação."
              : "Painel em tempo real com alunos, turmas, frequência e acompanhamento pedagógico da escola."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasComunicados && (
            <button
              type="button"
              onClick={() => setActiveModule("comunicados")}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-800 border border-slate-300 hover:bg-slate-50 shadow-xs transition-colors cursor-pointer"
            >
              <Megaphone className="h-4 w-4 text-indigo-700" />
              <span>Novo Comunicado</span>
            </button>
          )}
          {hasWhatsapp && hasFinanceiro && (
            <button
              type="button"
              disabled={sendingBatch || data.whatsapp.queueCount === 0}
              onClick={handleBatchPreventiveReminder}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-indigo-800 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <MessageCircle className="h-4 w-4" />
              <span>
                {sendingBatch
                  ? "Disparando..."
                  : `Enviar Avisos Pix (${data.whatsapp.queueCount})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Real KPI Grid */}
      <section
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          hasFinanceiro ? "xl:grid-cols-4" : "xl:grid-cols-2"
        } gap-4`}
      >
        {/* KPI 1: Alunos Ativos */}
        <div
          onClick={() => setActiveModule("alunos")}
          className="rounded-2xl bg-white p-5 border border-slate-300/80 border-t-4 border-t-indigo-600 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Alunos Ativos
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <GraduationCap className="h-4.5 w-4.5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-950 mt-3 tracking-tight">
            {data.kpis.activeStudentsCount}
          </p>
          <p className="text-xs font-medium text-slate-600 mt-1">
            {data.kpis.classroomsCount}{" "}
            {data.kpis.classroomsCount === 1 ? "turma" : "turmas"} •{" "}
            {data.kpis.occupancyPct}% de ocupação
          </p>
          <div className="mt-3 pt-3 border-t border-slate-200/80">
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-indigo-100/80 text-indigo-800">
              <TrendingUp className="h-3 w-3" />
              Limite do plano: {data.kpis.studentLimit} alunos
            </span>
          </div>
        </div>

        {/* KPI 2: Recebido no Mês */}
        {hasFinanceiro && (
          <div
            onClick={() => setActiveModule("financeiro")}
            className="rounded-2xl bg-white p-5 border border-slate-300/80 border-t-4 border-t-emerald-600 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Recebido ({data.kpis.latestCompetencia})
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Wallet className="h-4.5 w-4.5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-950 mt-3 tracking-tight">
              {formatCurrency(data.kpis.latestRecebido)}
            </p>
            <p className="text-xs font-medium text-slate-600 mt-1">
              de {formatCurrency(data.kpis.latestPrevisto)} previstos (
              {data.kpis.latestRecebidoPct.toFixed(1).replace(".", ",")}%)
            </p>
            <div className="mt-3 pt-3 border-t border-slate-200/80">
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-emerald-100/80 text-emerald-800">
                <TrendingUp className="h-3 w-3" />
                Dados reais do Financeiro
              </span>
            </div>
          </div>
        )}

        {/* KPI 3: Inadimplência Atual */}
        {hasFinanceiro && (
          <div
            onClick={() => setActiveModule("financeiro")}
            className="rounded-2xl bg-white p-5 border border-slate-300/80 border-t-4 border-t-amber-500 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Inadimplência ({data.kpis.latestCompetencia})
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <TrendingDown className="h-4.5 w-4.5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-950 mt-3 tracking-tight">
              {data.kpis.latestInadimplenciaPct.toFixed(1).replace(".", ",")}%
            </p>
            <p className="text-xs font-medium text-slate-600 mt-1">
              {data.kpis.overdueCount}{" "}
              {data.kpis.overdueCount === 1 ? "cobrança" : "cobranças"} •{" "}
              {formatCurrency(data.kpis.latestAtrasado)} em atraso
              {(data.kpis.latestEncargosAtraso ?? 0) > 0
                ? ` (inclui ${formatCurrency(data.kpis.latestEncargosAtraso ?? 0)} multa/juros)`
                : ""}
            </p>
            <div className="mt-3 pt-3 border-t border-slate-200/80">
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-900">
                Conformidade Lei 9.870/99
              </span>
            </div>
          </div>
        )}

        {/* KPI 4: Frequência Média */}
        <div
          onClick={() =>
            setActiveModule(hasRelatorios ? "relatorios" : "alunos")
          }
          className="rounded-2xl bg-white p-5 border border-slate-300/80 border-t-4 border-t-rose-600 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Frequência Média
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <ClipboardCheck className="h-4.5 w-4.5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-950 mt-3 tracking-tight">
            {data.kpis.overallFrequencyPct !== null
              ? `${data.kpis.overallFrequencyPct.toFixed(1).replace(".", ",")}%`
              : "—"}
          </p>
          <p className="text-xs font-medium text-slate-600 mt-1">
            {data.kpis.overallFrequencyPct === null
              ? "Nenhuma chamada lançada • "
              : ""}
            {data.kpis.teachersCount}{" "}
            {data.kpis.teachersCount === 1
              ? "professor ativo"
              : "professores ativos"}
          </p>
          <div className="mt-3 pt-3 border-t border-slate-200/80">
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-slate-200/80 text-slate-800">
              Consolidado das chamadas
            </span>
          </div>
        </div>
      </section>

      {/* Financial Evolution + WhatsApp Rule Summary */}
      {(hasFinanceiro || hasWhatsapp) && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {hasFinanceiro && (
            <div
              className={`${
                hasWhatsapp ? "lg:col-span-7" : "lg:col-span-12"
              } rounded-2xl bg-white p-6 border border-slate-300/80 shadow-sm flex flex-col justify-between`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    Receita Mensal x Em Aberto
                  </h2>
                  <p className="text-xs font-medium text-slate-600 mt-0.5">
                    Competências registradas no módulo Financeiro & Pix
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
                  <TrendingDown className="h-3.5 w-3.5" />
                  <span>
                    {data.kpis.latestInadimplenciaPct.toFixed(1).replace(".", ",")}%
                    inadimplência atual
                  </span>
                </div>
              </div>

              {/* Bar Chart */}
              <div
                className="mt-6 grid gap-3 sm:gap-4 items-end h-52 pt-4"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(
                    1,
                    data.monthlyRevenue.length
                  )}, minmax(0, 1fr))`,
                }}
              >
                {data.monthlyRevenue.map((item) => {
                  const receivedHeight = Math.round(
                    (item.recebido / maxMonthlyTotal) * 100
                  );
                  const pendingHeight =
                    item.pendente > 0
                      ? Math.max(8, Math.round((item.pendente / maxMonthlyTotal) * 100))
                      : 0;
                  return (
                    <div
                      key={item.competencia}
                      className="flex flex-col items-center gap-2 h-full justify-end group"
                    >
                      <span className="text-[11px] font-bold text-slate-700 group-hover:text-indigo-700 transition-colors">
                        {item.inadimplenciaPct.toFixed(1)}%
                      </span>
                      <div className="w-full max-w-12 flex flex-col justify-end h-36 rounded-xl overflow-hidden bg-slate-200/80 p-0.5 border border-slate-300/60">
                        {pendingHeight > 0 && (
                          <div
                            style={{ height: `${pendingHeight}%` }}
                            className="w-full bg-amber-500 rounded-t-md transition-all"
                            title={`Em aberto: ${formatCurrency(item.pendente)}`}
                          />
                        )}
                        <div
                          style={{ height: `${receivedHeight}%` }}
                          className="w-full bg-indigo-700 rounded-b-md transition-all group-hover:bg-indigo-600"
                          title={`Recebido: ${formatCurrency(item.recebido)}`}
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-700">
                        {item.month}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs font-medium text-slate-700">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-indigo-700" />
                    Recebido no mês
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-amber-500" />
                    Em aberto
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModule("financeiro")}
                  className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                >
                  <span>Ver módulo financeiro</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* WhatsApp Utility Package Card */}
          {hasWhatsapp && (
            <div
              className={`${
                hasFinanceiro ? "lg:col-span-5" : "lg:col-span-12"
              } rounded-2xl bg-white p-6 border border-slate-300/80 shadow-sm flex flex-col justify-between`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 border border-emerald-200">
                      <MessageCircle className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-950">
                        Avisos WhatsApp Oficial
                      </h2>
                      <p className="text-xs font-medium text-slate-600">
                        API Meta • Categoria Utilidade
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 border border-emerald-200">
                    Ativa
                  </span>
                </div>

                {/* Quota Progress */}
                <div className="mt-5 rounded-xl bg-slate-100/90 p-4 border border-slate-200">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      Consumo do pacote mensal
                    </span>
                    <span className="font-extrabold text-slate-950">
                      {data.whatsapp.used} /{" "}
                      {data.whatsapp.quota > 0 ? data.whatsapp.quota : "∞"} msgs
                    </span>
                  </div>
                  <div className="mt-2.5 h-2.5 w-full rounded-full bg-slate-300/80 overflow-hidden">
                    <div
                      style={{ width: `${whatsappPercent}%` }}
                      className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-slate-600">
                    <span>
                      Custo base Meta:{" "}
                      {data.whatsapp.costBRL.toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                      })}
                    </span>
                    <span>{whatsappPercent}% usado</span>
                  </div>
                </div>

                {/* Mini Metrics */}
                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-slate-100/80 p-3 border border-slate-200 text-center">
                    <p className="text-lg font-extrabold text-slate-950">
                      {data.whatsapp.readRatePct}%
                    </p>
                    <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                      Taxa leitura
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-200 text-center">
                    <p className="text-lg font-extrabold text-emerald-700">
                      {data.whatsapp.used}
                    </p>
                    <p className="text-[11px] font-semibold text-emerald-800 mt-0.5">
                      Enviadas
                    </p>
                  </div>
                  <div className="rounded-xl bg-indigo-50 p-3 border border-indigo-200 text-center">
                    <p className="text-lg font-extrabold text-indigo-700">
                      {data.whatsapp.queueCount}
                    </p>
                    <p className="text-[11px] font-semibold text-indigo-800 mt-0.5">
                      Na fila
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModule("whatsapp")}
                className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span>Configurar avisos e templates</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Delinquency Table + Pending Actions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {hasFinanceiro && (
          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-300/80 shadow-sm overflow-hidden flex flex-col">
            <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-950">
                  Cobranças em Aberto / Atraso
                </h2>
                <p className="text-xs font-medium text-slate-600 mt-0.5">
                  Envie a 2ª via com Pix direto para o responsável financeiro em 1 clique
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 border border-slate-300/80">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                Lei 9.870/99
              </span>
            </div>

            <div className="overflow-x-auto flex-1">
              {data.delinquencyList.length === 0 ? (
                <div className="p-8 text-center text-xs font-semibold text-emerald-700">
                  Nenhuma cobrança em aberto ou atraso no momento!
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                      <th className="py-3 px-5">Responsável / Aluno</th>
                      <th className="py-3 px-4">Valor</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {data.delinquencyList.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-slate-950 text-xs sm:text-sm">
                            {item.responsavel}
                          </p>
                          <p className="text-xs font-medium text-slate-600">
                            {item.aluno} • {item.turma} • Venc.{" "}
                            {formatDateBR(item.vencimento)}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-950 text-xs sm:text-sm whitespace-nowrap">
                          {formatCurrency(item.valor)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                              item.alreadySentWhatsapp
                                ? "bg-emerald-100 text-emerald-800"
                                : item.status === "atrasado"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {item.alreadySentWhatsapp
                              ? "Pix enviado"
                              : item.status === "atrasado"
                              ? "Em atraso"
                              : "A vencer"}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          {hasWhatsapp ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleSendSinglePix(
                                  item.id,
                                  item.responsavel,
                                  item.valor
                                )
                              }
                              disabled={sendingId === item.id}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                                item.alreadySentWhatsapp
                                  ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                  : "bg-indigo-600 text-white hover:bg-indigo-700 shadow-2xs"
                              }`}
                            >
                              {item.alreadySentWhatsapp ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Reenviar</span>
                                </>
                              ) : (
                                <>
                                  <Send className="h-3.5 w-3.5" />
                                  <span>
                                    {sendingId === item.id ? "..." : "Enviar Pix"}
                                  </span>
                                </>
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveModule("financeiro")}
                              className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
                            >
                              Ver boleto
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Pending Actions */}
        <div
          className={`${
            hasFinanceiro ? "lg:col-span-5" : "lg:col-span-12"
          } rounded-2xl bg-white p-5 sm:p-6 border border-slate-300/80 shadow-sm`}
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-950">
                Ações Prioritárias Hoje
              </h2>
              <p className="text-xs font-medium text-slate-600 mt-0.5">
                Geradas automaticamente a partir do banco de dados
              </p>
            </div>
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-700 border border-rose-200">
              {visiblePendingActions.length}
            </span>
          </div>

          <div
            className={
              hasFinanceiro
                ? "space-y-3"
                : "grid grid-cols-1 md:grid-cols-2 gap-3"
            }
          >
            {visiblePendingActions.map((action) => (
              <div
                key={action.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-slate-950">
                      {action.titulo}
                    </p>
                    <p className="text-[11px] font-medium text-slate-700 mt-0.5 leading-relaxed">
                      {action.detalhe}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveModule(action.targetModule)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                  >
                    <span>{action.ctaLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Summary: Announcements, Calendar, Classrooms */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {hasComunicados && (
          <div className="rounded-2xl bg-white p-5 border border-slate-300/80 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-indigo-700" />
                <span>Comunicados Recentes</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModule("comunicados")}
                className="text-xs font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                Ver todos
              </button>
            </div>
            <div className="space-y-3.5">
              {data.recentAnnouncements.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-slate-50 p-3 border border-slate-200"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-950 leading-snug">
                      {item.titulo}
                    </p>
                    {item.urgente && (
                      <span className="shrink-0 rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800 border border-rose-200">
                        Urgente
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-medium text-slate-600 mt-1">
                    {item.publico} • {item.lidos}/{item.totalDestinatarios} leituras
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        style={{ width: `${item.pctLido}%` }}
                        className="h-full rounded-full bg-indigo-600"
                      />
                    </div>
                    <span className="text-[11px] font-bold text-slate-700">
                      {item.pctLido}% lido
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {hasCalendario && (
          <div className="rounded-2xl bg-white p-5 border border-slate-300/80 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-indigo-700" />
                <span>Próximos Eventos</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModule("calendario")}
                className="text-xs font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                Calendário
              </button>
            </div>
            <div className="space-y-3">
              {data.upcomingEvents.length === 0 ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 text-center text-xs text-slate-500">
                  Nenhum evento agendado nos próximos dias.
                </div>
              ) : (
                data.upcomingEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center gap-3 rounded-xl p-2.5 bg-slate-50/70 border border-slate-200/80 hover:bg-slate-100/70 transition-colors"
                >
                  <div
                    className={`flex flex-col items-center justify-center h-11 w-11 rounded-xl border shrink-0 ${
                      EVENT_TYPE_STYLES[ev.tipo] ?? EVENT_TYPE_STYLES.evento
                    }`}
                  >
                    <span className="text-xs font-extrabold leading-none">
                      {ev.diaMes}
                    </span>
                    <span className="text-[9px] font-bold uppercase mt-0.5">
                      {ev.mesAbrev}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-950 truncate">
                      {ev.titulo}
                    </p>
                    <p className="text-[11px] font-medium text-slate-600 truncate mt-0.5">
                      {ev.detalhe}
                    </p>
                  </div>
                </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Classrooms Summary */}
        <div
          className={`rounded-2xl bg-white p-5 border border-slate-300/80 shadow-sm ${
            !hasComunicados && !hasCalendario
              ? "md:col-span-2 xl:col-span-3"
              : "md:col-span-2 xl:col-span-1"
          }`}
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-700" />
              <span>Turmas em Destaque</span>
            </h3>
            <button
              type="button"
              onClick={() => setActiveModule("alunos")}
              className="text-xs font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
            >
              Todas ({data.kpis.classroomsCount})
            </button>
          </div>
          <div className="space-y-3">
            {data.classroomsSummary.map((turma) => (
              <div
                key={turma.id}
                className="rounded-xl bg-slate-50 p-3 border border-slate-200"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-950">
                      {turma.nome}{" "}
                      <span className="font-medium text-slate-600">
                        • {turma.turno}
                      </span>
                    </p>
                    <p className="text-[11px] font-medium text-slate-600 mt-0.5">
                      {turma.docente}
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-xs font-extrabold ${
                        turma.frequencia === null
                          ? "text-slate-400"
                          : "text-emerald-700"
                      }`}
                    >
                      {turma.frequencia === null
                        ? "Sem chamadas"
                        : `${turma.frequencia.toFixed(1)}%`}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-600">
                      {turma.alunos}/{turma.capacidade}{" "}
                      {turma.alunos === 1 ? "aluno" : "alunos"}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
