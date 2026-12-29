"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileSignature,
  Megaphone,
  Plus,
  Send,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import {
  AnnouncementRecord,
  AnnouncementType,
  ClassroomRecord,
} from "@/lib/academic";

function formatDateTimeBR(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateBR(iso: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function AnnouncementsModule() {
  const { activeSchool, showToast } = useRole();

  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const [typeFilter, setTypeFilter] = useState<"todos" | AnnouncementType>("todos");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Create Modal
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [tipo, setTipo] = useState<AnnouncementType>("comunicado");
  const [titulo, setTitulo] = useState<string>("");
  const [conteudo, setConteudo] = useState<string>("");
  const [targetClassroomId, setTargetClassroomId] = useState<string>("");
  const [canal, setCanal] = useState<string>("Portal");
  const [urgente, setUrgente] = useState<boolean>(false);
  const [eventDate, setEventDate] = useState<string>("");

  const loadData = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback") return;
    setLoading(true);
    try {
      const [aRes, cRes] = await Promise.all([
        fetch(`/api/schools/${activeSchool.id}/announcements`, {
          cache: "no-store",
        }),
        fetch(`/api/schools/${activeSchool.id}/classrooms`, {
          cache: "no-store",
        }),
      ]);
      if (aRes.ok) {
        const data = await aRes.json();
        setAnnouncements(data.announcements ?? []);
      }
      if (cRes.ok) {
        const cData = await cRes.json();
        setClassrooms(cData.classrooms ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeSchool.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const kpis = useMemo(() => {
    const total = announcements.length;
    const auths = announcements.filter((a) => a.tipo === "autorizacao");
    const totalPendingAuth = auths.reduce(
      (acc, a) => acc + a.pendingAuthCount,
      0
    );
    const totalReadPossible = announcements.reduce(
      (acc, a) => acc + a.totalRecipients,
      0
    );
    const totalReadActual = announcements.reduce(
      (acc, a) => acc + a.readCount,
      0
    );
    const avgReadPct =
      totalReadPossible > 0
        ? Math.round((totalReadActual / totalReadPossible) * 100)
        : 0;

    return {
      total,
      comunicadosCount: total - auths.length,
      authsCount: auths.length,
      totalPendingAuth,
      avgReadPct,
    };
  }, [announcements]);

  const filtered = useMemo(() => {
    if (typeFilter === "todos") return announcements;
    return announcements.filter((a) => a.tipo === typeFilter);
  }, [announcements, typeFilter]);

  const openModal = (presetType: AnnouncementType) => {
    setTipo(presetType);
    setTitulo("");
    setConteudo("");
    setTargetClassroomId("");
    setCanal("Portal");
    setUrgente(presetType === "autorizacao");
    setEventDate("");
    setModalOpen(true);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim() || !conteudo.trim()) return;
    if (!targetClassroomId) {
      showToast(
        "Selecione o público-alvo",
        "Escolha uma turma específica ou a opção Escola inteira antes de publicar."
      );
      return;
    }

    const selectedRoom =
      targetClassroomId === "todas"
        ? null
        : classrooms.find((c) => c.id === targetClassroomId) ?? null;
    const recipientCount =
      targetClassroomId === "todas"
        ? classrooms.reduce((acc, c) => acc + c.activeStudentsCount, 0)
        : selectedRoom?.activeStudentsCount ?? 0;
    const targetLabel =
      targetClassroomId === "todas"
        ? "Escola inteira"
        : selectedRoom?.nome ?? "turma selecionada";

    if (recipientCount === 0) {
      const okZero = window.confirm(
        `Atenção: o público selecionado (${targetLabel}) possui 0 alunos ativos no momento. Deseja publicar mesmo assim?`
      );
      if (!okZero) return;
    }

    if (canal === "Portal + WhatsApp") {
      const confirmed = window.confirm(
        `Confirmar disparo via Portal + WhatsApp para ${recipientCount} família(s) (${targetLabel})?`
      );
      if (!confirmed) return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/announcements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: titulo.trim(),
          conteudo: conteudo.trim(),
          tipo,
          targetClassroomId,
          canal,
          urgente,
          eventDate: eventDate.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("Erro ao publicar", data.error ?? "Tente novamente.");
        return;
      }
      setModalOpen(false);
      showToast(
        tipo === "autorizacao"
          ? "Autorização enviada!"
          : "Comunicado publicado!",
        "As famílias já podem visualizar e responder no Portal do Responsável."
      );
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: AnnouncementRecord) => {
    if (!window.confirm(`Excluir "${item.titulo}"?`)) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/announcements/${item.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        showToast("Erro ao excluir", "Não foi possível remover.");
        return;
      }
      showToast("Removido", `"${item.titulo}" foi excluído.`);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 border border-indigo-200">
            <Megaphone className="h-3.5 w-3.5" />
            <span>Comunicação Oficial • {activeSchool.nome}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-2 tracking-tight">
            Comunicados & Autorizações
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Envie avisos segmentados por turma ou para toda a escola com{" "}
            <strong>confirmação de leitura</strong> e{" "}
            <strong>assinatura digital</strong> de passeios e atividades pelas famílias.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openModal("autorizacao")}
            className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-800 shadow-2xs cursor-pointer"
          >
            <FileSignature className="h-4 w-4 text-amber-600" />
            <span>Nova Autorização</span>
          </button>
          <button
            type="button"
            onClick={() => openModal("comunicado")}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Comunicado</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Publicações Ativas
            </p>
            <Megaphone className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-950 mt-2">
            {kpis.total}
          </p>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            {kpis.comunicadosCount} comunicados • {kpis.authsCount} autorizações
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Taxa Média de Leitura
            </p>
            <Eye className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-800 mt-2">
            {kpis.avgReadPct}%
          </p>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            Confirmações registradas no Portal
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
              Autorizações Digitais
            </p>
            <FileSignature className="h-4 w-4 text-amber-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-950 mt-2">
            {kpis.authsCount}
          </p>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            Passeios e atividades ativas
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
              Assinaturas Pendentes
            </p>
            <AlertCircle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="text-2xl font-extrabold text-rose-800 mt-2">
            {kpis.totalPendingAuth}
          </p>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            Famílias aguardando resposta
          </p>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "todos", label: "Todos" },
            { id: "comunicado", label: "Comunicados" },
            { id: "autorizacao", label: "Autorizações Digitais" },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTypeFilter(opt.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition-colors cursor-pointer ${
              typeFilter === opt.id
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Announcements List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-40 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-300/80 p-10 text-center text-sm text-slate-500">
          Nenhum comunicado ou autorização publicado ainda.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const readPct =
              item.totalRecipients > 0
                ? Math.round((item.readCount / item.totalRecipients) * 100)
                : 0;
            const isExpanded = expandedId === item.id;

            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                          item.tipo === "autorizacao"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-indigo-50 text-indigo-700 border-indigo-200"
                        }`}
                      >
                        {item.tipo === "autorizacao" ? (
                          <FileSignature className="h-3 w-3" />
                        ) : (
                          <Megaphone className="h-3 w-3" />
                        )}
                        {item.tipo === "autorizacao"
                          ? "Autorização Digital"
                          : "Comunicado"}
                      </span>

                      {item.urgente && (
                        <span className="rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold">
                          Urgente
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold">
                        <Users className="h-3 w-3" />
                        {item.targetClassroomName}
                      </span>

                      {item.eventDate && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold">
                          <Calendar className="h-3 w-3" />
                          Evento: {formatDateBR(item.eventDate)}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-slate-950">
                      {item.titulo}
                    </h3>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {item.conteudo}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Enviado por {item.createdBy} via {item.canal} •{" "}
                      {formatDateTimeBR(item.createdAt)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    disabled={saving}
                    title="Excluir publicação"
                    className="self-start rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Progress & Metrics */}
                <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex-1 max-w-md space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-700">
                        Confirmação de leitura ({item.readCount}/
                        {item.totalRecipients} famílias)
                      </span>
                      <span className="text-indigo-700">{readPct}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all"
                        style={{ width: `${Math.min(100, readPct)}%` }}
                      />
                    </div>
                  </div>

                  {item.tipo === "autorizacao" && (
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {item.authorizedCount} autorizados
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1">
                        <XCircle className="h-3.5 w-3.5" />
                        {item.declinedCount} recusados
                      </span>
                      <span className="rounded-lg bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1">
                        {item.pendingAuthCount} pendentes
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId((prev) => (prev === item.id ? null : item.id))
                    }
                    className="inline-flex items-center gap-1.5 self-start md:self-center rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <span>Ver confirmações</span>
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {/* Expanded Responses List */}
                {isExpanded && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Registros das famílias ({item.responses?.length ?? 0})
                    </p>
                    {!item.responses || item.responses.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">
                        Nenhuma família confirmou leitura ou assinou ainda.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {item.responses.map((r) => (
                          <div
                            key={r.id}
                            className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-bold text-slate-900">
                                {r.studentName}
                              </span>{" "}
                              <span className="text-slate-500">
                                ({r.classroomName ?? "Sem turma"}) • Resp.:{" "}
                                {r.signedBy || r.guardianName}
                              </span>
                              {r.observacao && (
                                <p className="text-[11px] text-slate-600 italic mt-0.5">
                                  &ldquo;{r.observacao}&rdquo;
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              {r.authStatus === "autorizado" && (
                                <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 font-bold">
                                  Autorizado
                                </span>
                              )}
                              {r.authStatus === "recusado" && (
                                <span className="rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 font-bold">
                                  Não autorizado
                                </span>
                              )}
                              {r.readAt && (
                                <span className="text-[11px] text-slate-500">
                                  {formatDateTimeBR(r.signedAt ?? r.readAt)}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">
                  {tipo === "autorizacao"
                    ? "Nova Autorização Digital"
                    : "Novo Comunicado Oficial"}
                </h2>
                <p className="text-xs text-slate-600">
                  Fica disponível imediatamente no Portal da Família.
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

            <form onSubmit={handlePublish} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setTipo("comunicado")}
                  className={`rounded-lg py-2 text-xs font-bold cursor-pointer ${
                    tipo === "comunicado"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-700"
                  }`}
                >
                  Comunicado
                </button>
                <button
                  type="button"
                  onClick={() => setTipo("autorizacao")}
                  className={`rounded-lg py-2 text-xs font-bold cursor-pointer ${
                    tipo === "autorizacao"
                      ? "bg-amber-500 text-slate-950 shadow-xs"
                      : "text-slate-700"
                  }`}
                >
                  Autorização Digital
                </button>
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
                  placeholder={
                    tipo === "autorizacao"
                      ? "Ex: Autorização: Passeio ao Jardim Botânico"
                      : "Ex: Reunião de Pais — Encerramento do Semestre"
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Mensagem *
                </label>
                <textarea
                  rows={4}
                  required
                  value={conteudo}
                  onChange={(e) => setConteudo(e.target.value)}
                  placeholder="Escreva os detalhes importantes para as famílias..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Público-alvo *
                  </label>
                  <select
                    required
                    value={targetClassroomId}
                    onChange={(e) => setTargetClassroomId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="">Selecione o público...</option>
                    <option value="todas">
                      Todas as turmas — Escola inteira ({classrooms.reduce((acc, c) => acc + c.activeStudentsCount, 0)} alunos)
                    </option>
                    {classrooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        Somente {c.nome} ({c.turno} • {c.activeStudentsCount} aluno{c.activeStudentsCount === 1 ? "" : "s"})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Data do evento (opcional)
                  </label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={urgente}
                    onChange={(e) => setUrgente(e.target.checked)}
                    className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  <span>Marcar como aviso urgente</span>
                </label>

                <select
                  value={canal}
                  onChange={(e) => setCanal(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-800 bg-white"
                >
                  <option value="Portal">Somente Portal (seguro)</option>
                  <option value="Portal + WhatsApp">Portal + WhatsApp (requer confirmação)</option>
                </select>
              </div>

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
                  className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{saving ? "Publicando..." : "Publicar Agora"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
