"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCheck,
  CheckCircle2,
  Clock,
  DollarSign,
  History,
  MessageCircle,
  Save,
  Send,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import {
  WhatsappLogRecord,
  WhatsappQueueItem,
  WhatsappRuleRecord,
} from "@/lib/academic";

type ActiveTab = "fila" | "regras" | "historico";

function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function formatDateTimeBR(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function WhatsappModule() {
  const { activeSchool, showToast } = useRole();

  const [activeTab, setActiveTab] = useState<ActiveTab>("fila");
  const [rules, setRules] = useState<WhatsappRuleRecord[]>([]);
  const [queue, setQueue] = useState<WhatsappQueueItem[]>([]);
  const [logs, setLogs] = useState<WhatsappLogRecord[]>([]);
  const [totalInvoicesCount, setTotalInvoicesCount] = useState<number>(0);
  const [quota, setQuota] = useState({
    limit: activeSchool.whatsappQuota || 1000,
    usedThisMonth: 0,
    readRatePct: 0,
    estimatedMetaCostBRL: 0,
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sendingBatch, setSendingBatch] = useState<boolean>(false);
  const [savingRuleId, setSavingRuleId] = useState<string | null>(null);
  const [templateDrafts, setTemplateDrafts] = useState<Record<string, string>>({});

  const loadWhatsapp = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback") return;
    setLoading(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/whatsapp`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const loadedRules: WhatsappRuleRecord[] = data.rules ?? [];
      setRules(loadedRules);
      setQueue(data.queue ?? []);
      setLogs(data.logs ?? []);
      if (typeof data.totalInvoicesCount === "number") {
        setTotalInvoicesCount(data.totalInvoicesCount);
      }
      if (data.quota) setQuota(data.quota);

      const drafts: Record<string, string> = {};
      for (const r of loadedRules) {
        drafts[r.id] = r.template;
      }
      setTemplateDrafts(drafts);
    } finally {
      setLoading(false);
    }
  }, [activeSchool.id]);

  useEffect(() => {
    loadWhatsapp();
  }, [loadWhatsapp]);

  const quotaPct =
    quota.limit > 0
      ? Math.min(100, Math.round((quota.usedThisMonth / quota.limit) * 100))
      : 0;

  const handleSendOne = async (item: WhatsappQueueItem) => {
    setSendingId(item.invoiceId);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_one",
          invoiceId: item.invoiceId,
          ruleCode: item.recommendedRuleCode,
        }),
      });
      if (!res.ok) {
        showToast("Erro no disparo", "Não foi possível enviar a mensagem.");
        return;
      }
      showToast(
        "WhatsApp disparado!",
        `Lembrete (${item.recommendedRuleCode}) com Pix enviado para ${item.recipientName} (${item.phone}).`
      );
      await loadWhatsapp();
    } finally {
      setSendingId(null);
    }
  };

  const handleSendBatch = async () => {
    if (queue.length === 0) {
      showToast("Fila vazia", "Não há cobranças em aberto para disparo.");
      return;
    }
    setSendingBatch(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_batch" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("Erro no disparo em lote", data.error ?? "Tente novamente.");
        return;
      }
      showToast(
        "Lote disparado com sucesso!",
        `${data.sentCount ?? 0} lembretes com Pix enviados via WhatsApp (categoria Utilidade).`
      );
      await loadWhatsapp();
    } finally {
      setSendingBatch(false);
    }
  };

  const handleToggleRule = async (rule: WhatsappRuleRecord) => {
    setSavingRuleId(rule.id);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/whatsapp/rules/${rule.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ativo: !rule.ativo }),
        }
      );
      if (!res.ok) return;
      showToast(
        rule.ativo ? "Regra pausada" : "Regra ativada",
        `${rule.code} — ${rule.titulo}`
      );
      await loadWhatsapp();
    } finally {
      setSavingRuleId(null);
    }
  };

  const handleSaveRuleTemplate = async (rule: WhatsappRuleRecord) => {
    const nextTemplate = (templateDrafts[rule.id] ?? "").trim();
    if (!nextTemplate) return;
    setSavingRuleId(rule.id);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/whatsapp/rules/${rule.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ template: nextTemplate }),
        }
      );
      if (!res.ok) return;
      showToast("Template salvo", `Mensagem da regra ${rule.code} atualizada.`);
      await loadWhatsapp();
    } finally {
      setSavingRuleId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
            <MessageCircle className="h-3.5 w-3.5" />
            <span>API Oficial Meta • {activeSchool.nome}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-2 tracking-tight">
            Avisos WhatsApp & Disparos Pix
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Automatize lembretes preventivos (D-3, D0) e pós-vencimento (D+3) ligados diretamente às mensalidades reais com{" "}
            <strong>Pix Copia e Cola</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSendBatch}
          disabled={sendingBatch || queue.length === 0}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold shadow-sm cursor-pointer disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span>
            {sendingBatch
              ? "Disparando..."
              : `Disparar Fila (${queue.length})`}
          </span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Cota Mensal WhatsApp
            </p>
            <MessageCircle className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold text-slate-950">
              {quota.usedThisMonth}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              / {quota.limit > 0 ? quota.limit : "∞"} msgs
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full"
              style={{ width: `${quotaPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Fila Pronta p/ Disparo
            </p>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-950 mt-2">
            {queue.length}
          </p>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            Cobranças em aberto ou atraso
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Taxa de Leitura
            </p>
            <CheckCheck className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-extrabold text-indigo-700 mt-2">
            {quota.readRatePct}%
          </p>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            Mensagens lidas pelas famílias
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Custo Estimado Meta
            </p>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-950 mt-2">
            {formatBRL(quota.estimatedMetaCostBRL)}
          </p>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            Categoria Utilidade (~R$ 0,035/msg)
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-300/80 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("fila")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "fila"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
          }`}
        >
          <Send className="h-3.5 w-3.5" />
          <span>Fila de Disparos ({queue.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("regras")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "regras"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>Regras de Envio ({rules.filter((r) => r.ativo).length} ativas)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("historico")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "historico"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
          }`}
        >
          <History className="h-3.5 w-3.5" />
          <span>Histórico de Envios ({logs.length})</span>
        </button>
      </div>

      {/* TAB 1: FILA DE DISPAROS */}
      {activeTab === "fila" && (
        <div className="space-y-4">
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Carregando fila de disparos...
            </div>
          ) : queue.length === 0 ? (
            <div
              className={`rounded-2xl border p-8 text-center ${
                totalInvoicesCount === 0
                  ? "bg-slate-50 border-slate-200"
                  : "bg-emerald-50 border-emerald-200"
              }`}
            >
              <CheckCircle2
                className={`h-8 w-8 mx-auto ${
                  totalInvoicesCount === 0 ? "text-slate-400" : "text-emerald-600"
                }`}
              />
              <p
                className={`text-sm font-extrabold mt-2 ${
                  totalInvoicesCount === 0 ? "text-slate-900" : "text-emerald-950"
                }`}
              >
                {totalInvoicesCount === 0
                  ? "Nenhuma cobrança cadastrada ainda."
                  : "Fila zerada! Todas as mensalidades estão pagas."}
              </p>
              <p
                className={`text-xs mt-1 ${
                  totalInvoicesCount === 0 ? "text-slate-600" : "text-emerald-800"
                }`}
              >
                {totalInvoicesCount === 0
                  ? "Gere mensalidades no módulo Financeiro para que os avisos apareçam automaticamente aqui."
                  : "Quando houver novas mensalidades a vencer ou em atraso no Financeiro, elas aparecerão aqui automaticamente."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {queue.map((item) => (
                <div
                  key={item.invoiceId}
                  className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                              item.invoiceStatus === "atrasado"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-indigo-50 text-indigo-700 border-indigo-200"
                            }`}
                          >
                            Regra {item.recommendedRuleCode}
                          </span>
                          <span className="text-xs font-bold text-slate-500">
                            Venc. {formatDateBR(item.vencimento)}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-950 mt-1.5">
                          {item.recipientName}{" "}
                          <span className="font-semibold text-slate-500">
                            ({item.phone})
                          </span>
                        </h3>
                        <p className="text-xs text-slate-600">
                          Aluno: <strong>{item.studentName}</strong>
                          {item.classroomName ? ` • ${item.classroomName}` : ""} —{" "}
                          {item.descricao}
                        </p>
                      </div>
                      <span className="text-base font-extrabold text-slate-950 shrink-0">
                        {formatBRL(item.valorFinal)}
                      </span>
                    </div>

                    {/* WhatsApp Bubble Preview */}
                    <div className="rounded-2xl rounded-tl-none bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-slate-800 leading-relaxed">
                      <p>{item.previewMessage}</p>
                      {item.pixCopiaECola && (
                        <p className="mt-2 font-mono text-[10px] text-emerald-800 bg-white/80 rounded-lg px-2 py-1 border border-emerald-200 truncate">
                          PIX: {item.pixCopiaECola}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={sendingId === item.invoiceId}
                      onClick={() => handleSendOne(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {sendingId === item.invoiceId
                          ? "Enviando..."
                          : "Enviar Pix no WhatsApp"}
                      </span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REGRAS DA RÉGUA */}
      {activeTab === "regras" && (
        <div className="space-y-4">
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 flex items-center gap-2 text-xs text-indigo-900">
            <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" />
            <span>
              Variáveis disponíveis nos templates:{" "}
              <code className="font-mono font-bold">{"{{responsavel}}"}</code>,{" "}
              <code className="font-mono font-bold">{"{{aluno}}"}</code>,{" "}
              <code className="font-mono font-bold">{"{{valor}}"}</code> e{" "}
              <code className="font-mono font-bold">{"{{vencimento}}"}</code>.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className={`rounded-2xl bg-white border p-5 shadow-2xs space-y-3 ${
                  rule.ativo ? "border-emerald-300" : "border-slate-300/80 opacity-80"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-slate-900 text-white px-2.5 py-0.5 text-xs font-extrabold">
                        {rule.code}
                      </span>
                      <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold">
                        Meta: {rule.categoria}
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-950 mt-2">
                      {rule.titulo}
                    </h3>
                  </div>

                  <button
                    type="button"
                    disabled={savingRuleId === rule.id}
                    onClick={() => handleToggleRule(rule)}
                    className={`rounded-full px-3 py-1 text-xs font-bold border transition-colors cursor-pointer ${
                      rule.ativo
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-100 text-slate-600 border-slate-300"
                    }`}
                  >
                    {rule.ativo ? "Ativa" : "Pausada"}
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={templateDrafts[rule.id] ?? rule.template}
                  onChange={(e) =>
                    setTemplateDrafts((prev) => ({
                      ...prev,
                      [rule.id]: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingRuleId === rule.id}
                    onClick={() => handleSaveRuleTemplate(rule)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Salvar Template</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: HISTÓRICO DE ENVIOS */}
      {activeTab === "historico" && (
        <div className="rounded-2xl bg-white border border-slate-300/80 shadow-2xs overflow-x-auto">
          {logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhum disparo registrado ainda.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-3">Destinatário / Aluno</th>
                  <th className="py-3 px-3">Regra</th>
                  <th className="py-3 px-3">Mensagem</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-xs font-semibold text-slate-600 whitespace-nowrap">
                      {formatDateTimeBR(log.createdAt)}
                    </td>
                    <td className="py-3 px-3">
                      <p className="text-xs font-extrabold text-slate-950">
                        {log.recipientName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {log.phone} • {log.studentName}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-800">
                        {log.ruleCode}
                      </span>
                    </td>
                    <td className="py-3 px-3 max-w-md">
                      <p className="text-xs text-slate-700 line-clamp-2">
                        {log.message}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                          log.status === "lido"
                            ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        <CheckCheck className="h-3 w-3" />
                        {log.status === "lido" ? "Lido" : "Entregue"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
