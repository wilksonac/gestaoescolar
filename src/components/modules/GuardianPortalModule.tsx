"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BellRing,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  FileSignature,
  GraduationCap,
  Megaphone,
  Printer,
  QrCode,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import {
  AnnouncementRecord,
  BIMESTRES,
  InvoiceRecord,
  StudentOccurrenceRecord,
  StudentRecord,
} from "@/lib/academic";
import type {
  StudentGradeEntry,
  StudentPerformanceSummary,
} from "@/app/api/schools/[id]/performance/route";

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

function formatScore(val: number | null | undefined): string {
  if (val === null || val === undefined) return "—";
  return val.toFixed(1).replace(".", ",");
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getFamilyKey(student: StudentRecord): string {
  const phoneDigits = student.guardianPhone.replace(/\D/g, "");
  if (phoneDigits.length >= 8) return `phone:${phoneDigits}`;
  if (student.guardianEmail && student.guardianEmail.trim()) {
    return `email:${student.guardianEmail.trim().toLowerCase()}`;
  }
  return `name:${student.guardianName.trim().toLowerCase()}`;
}

export function GuardianPortalModule() {
  const { user, activeSchool, activeModule, setActiveModule, showToast } = useRole();
  const isRealGuardian = user?.role === "responsavel";

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [performance, setPerformance] =
    useState<StudentPerformanceSummary | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [occurrences, setOccurrences] = useState<StudentOccurrenceRecord[]>([]);
  const [attendanceHistory, setAttendanceHistory] = useState<
    Array<{
      id: string;
      date: string;
      disciplina: string;
      status: "presente" | "falta" | "justificada";
      observacao: string | null;
    }>
  >([]);
  const [justifyRecord, setJustifyRecord] = useState<{
    id: string;
    date: string;
    disciplina: string;
  } | null>(null);
  const [justifyText, setJustifyText] = useState<string>("");
  const [justifyFileName, setJustifyFileName] = useState<string>("");
  const [submittingJustify, setSubmittingJustify] = useState<boolean>(false);
  const [loadingBase, setLoadingBase] = useState<boolean>(true);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [authNotes, setAuthNotes] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [receiptInvoice, setReceiptInvoice] = useState<InvoiceRecord | null>(null);
  const [detailBimestre, setDetailBimestre] = useState<string>(
    activeSchool.bimestreAtual || "2º Bimestre"
  );

  // Popup state for new/unread notices & teacher messages
  const [popupDismissedInSession, setPopupDismissedInSession] = useState<boolean>(false);
  const [dontShowAgainChecked, setDontShowAgainChecked] = useState<boolean>(false);
  const [storedDismissedIds, setStoredDismissedIds] = useState<string[]>([]);

  const dismissedStorageKey =
    activeSchool.id && selectedStudentId
      ? `ge_dismissed_notices_${activeSchool.id}_${selectedStudentId}`
      : "";

  useEffect(() => {
    setPopupDismissedInSession(false);
    setDontShowAgainChecked(false);
    if (!dismissedStorageKey) {
      setStoredDismissedIds([]);
      return;
    }
    try {
      const raw = window.localStorage.getItem(dismissedStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setStoredDismissedIds(Array.isArray(parsed) ? parsed : []);
    } catch {
      setStoredDismissedIds([]);
    }
  }, [dismissedStorageKey]);

  const hasFinanceModule = activeSchool.enabledModules.includes("financeiro");

  // Load list of active students in the school for family persona switcher
  const loadStudents = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback") return;
    setLoadingBase(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/students`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const activeList: StudentRecord[] = (data.students ?? []).filter(
        (s: StudentRecord) => s.status === "ativo"
      );
      setStudents(activeList);

      setSelectedStudentId((prev) => {
        if (prev && activeList.some((s) => s.id === prev)) return prev;
        const lucas = activeList.find((s) =>
          s.nome.toLowerCase().includes("lucas costa")
        );
        return lucas?.id ?? activeList[0]?.id ?? "";
      });
    } finally {
      setLoadingBase(false);
    }
  }, [activeSchool.id]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  // Load performance + invoices for the selected student
  const loadStudentDetails = useCallback(async () => {
    if (!activeSchool.id || !selectedStudentId) return;
    setLoadingDetails(true);
    try {
      const requests: Promise<Response>[] = [
        fetch(
          `/api/schools/${activeSchool.id}/performance?studentId=${encodeURIComponent(selectedStudentId)}`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/schools/${activeSchool.id}/announcements?studentId=${encodeURIComponent(selectedStudentId)}`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/schools/${activeSchool.id}/occurrences?studentId=${encodeURIComponent(selectedStudentId)}&familyOnly=true`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/schools/${activeSchool.id}/attendance?studentId=${encodeURIComponent(selectedStudentId)}`,
          { cache: "no-store" }
        ),
      ];
      if (hasFinanceModule) {
        requests.push(
          fetch(
            `/api/schools/${activeSchool.id}/invoices?studentId=${encodeURIComponent(selectedStudentId)}&competencia=todas`,
            { cache: "no-store" }
          )
        );
      }

      const [perfRes, annRes, occRes, attRes, invRes] = await Promise.all(requests);
      if (perfRes?.ok) {
        const pData = await perfRes.json();
        setPerformance(pData.students?.[0] ?? null);
      }
      if (annRes?.ok) {
        const aData = await annRes.json();
        setAnnouncements(aData.announcements ?? []);
      }
      if (occRes?.ok) {
        const oData = await occRes.json();
        setOccurrences(oData.occurrences ?? []);
      }
      if (attRes?.ok) {
        const atData = await attRes.json();
        setAttendanceHistory(atData.records ?? []);
      } else {
        setAttendanceHistory([]);
      }
      if (invRes?.ok) {
        const iData = await invRes.json();
        setInvoices(iData.invoices ?? []);
      } else if (!hasFinanceModule) {
        setInvoices([]);
      }
    } finally {
      setLoadingDetails(false);
    }
  }, [activeSchool.id, selectedStudentId, hasFinanceModule]);

  useEffect(() => {
    loadStudentDetails();
  }, [loadStudentDetails]);

  const families = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        guardianName: string;
        guardianPhone: string;
        children: StudentRecord[];
      }
    >();
    for (const s of students) {
      const key = getFamilyKey(s);
      const existing = map.get(key);
      if (existing) {
        existing.children.push(s);
      } else {
        map.set(key, {
          key,
          guardianName: s.guardianName,
          guardianPhone: s.guardianPhone,
          children: [s],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (b.children.length !== a.children.length) {
        return b.children.length - a.children.length;
      }
      return a.guardianName.localeCompare(b.guardianName, "pt-BR");
    });
  }, [students]);

  const currentStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? students[0] ?? null,
    [students, selectedStudentId]
  );

  const currentFamily = useMemo(() => {
    if (!currentStudent) return families[0] ?? null;
    const key = getFamilyKey(currentStudent);
    return families.find((f) => f.key === key) ?? families[0] ?? null;
  }, [families, currentStudent]);

  // Organize grades by disciplina -> bimestre -> entry (always includes all curriculum subjects)
  const subjectRows = useMemo(() => {
    if (!performance) return [];
    const bySubject = new Map<string, Map<string, StudentGradeEntry>>();

    for (const subj of performance.curriculumSubjects ?? []) {
      if (subj && !bySubject.has(subj)) {
        bySubject.set(subj, new Map<string, StudentGradeEntry>());
      }
    }

    for (const g of performance.grades) {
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
        return { disciplina, bimMap, finalAvg };
      });
  }, [performance]);

  const openInvoices = useMemo(
    () =>
      invoices.filter((i) => i.status === "atrasado" || i.status === "pendente"),
    [invoices]
  );

  const paidInvoices = useMemo(
    () => invoices.filter((i) => i.status === "pago"),
    [invoices]
  );

  const generalAnnouncements = useMemo(
    () => announcements.filter((a) => a.tipo === "comunicado"),
    [announcements]
  );

  const authRequests = useMemo(
    () => announcements.filter((a) => a.tipo === "autorizacao"),
    [announcements]
  );

  // Collect unread announcements, pending authorizations, and recent family-visible teacher notes
  const popupItems = useMemo(() => {
    const items: {
      uid: string;
      kind: "comunicado" | "autorizacao" | "recado";
      id: string;
      titulo: string;
      texto: string;
      meta: string;
      urgente?: boolean;
      announcement?: AnnouncementRecord;
    }[] = [];

    for (const a of announcements) {
      const isUnread = !a.myResponse?.readAt;
      const isPendingAuth = a.tipo === "autorizacao" && !a.myResponse?.authStatus;
      if (isUnread || isPendingAuth) {
        items.push({
          uid: `ann:${a.id}`,
          kind: a.tipo === "autorizacao" ? "autorizacao" : "comunicado",
          id: a.id,
          titulo: a.titulo,
          texto: a.conteudo,
          meta: `${a.createdBy} • ${a.targetClassroomName ?? "Escola"}`,
          urgente: a.urgente,
          announcement: a,
        });
      }
    }

    for (const occ of occurrences.slice(0, 3)) {
      items.push({
        uid: `occ:${occ.id}`,
        kind: "recado",
        id: occ.id,
        titulo: occ.titulo,
        texto: occ.descricao,
        meta: `${occ.teacherName} • ${formatDateBR(occ.data)}`,
      });
    }

    const dismissedSet = new Set(storedDismissedIds);
    return items.filter((item) => !dismissedSet.has(item.uid));
  }, [announcements, occurrences, storedDismissedIds]);

  const showNoticePopup =
    !loadingBase &&
    !loadingDetails &&
    !popupDismissedInSession &&
    popupItems.length > 0;

  const closeNoticePopup = (persistAll?: boolean) => {
    const shouldPersist = persistAll ?? true;
    if (shouldPersist && dismissedStorageKey && popupItems.length > 0) {
      const nextIds = Array.from(
        new Set([...storedDismissedIds, ...popupItems.map((i) => i.uid)])
      );
      setStoredDismissedIds(nextIds);
      try {
        window.localStorage.setItem(dismissedStorageKey, JSON.stringify(nextIds));
      } catch {
        // ignore storage errors
      }
    }
    setPopupDismissedInSession(true);
  };

  const handleRespondAnnouncement = async (
    item: AnnouncementRecord,
    action: "read" | "authorize" | "decline"
  ) => {
    if (!currentStudent) return;
    setRespondingId(item.id);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/announcements/${item.id}/respond`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: currentStudent.id,
            action,
            signedBy: currentStudent.guardianName,
            observacao: authNotes[item.id] ?? "",
          }),
        }
      );
      if (!res.ok) {
        showToast("Erro ao registrar", "Não foi possível salvar sua confirmação.");
        return;
      }
      if (action === "read") {
        showToast("Leitura confirmada", "A escola foi notificada da sua leitura.");
      } else if (action === "authorize") {
        showToast(
          "Autorização assinada!",
          `Assinatura digital registrada em nome de ${currentStudent.guardianName}.`
        );
      } else {
        showToast(
          "Resposta registrada",
          "A escola foi informada que o aluno não participará."
        );
      }
      await loadStudentDetails();
    } finally {
      setRespondingId(null);
    }
  };

  const handleSubmitJustify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!justifyRecord || !justifyText.trim()) return;
    setSubmittingJustify(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/attendance`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordId: justifyRecord.id,
          justificativa: justifyText.trim(),
          anexoNome: justifyFileName || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("Erro ao justificar", data.error ?? "Tente novamente.");
        return;
      }
      showToast(
        "Falta justificada",
        `Justificativa de ${formatDateBR(justifyRecord.date)} registrada com sucesso.`
      );
      setJustifyRecord(null);
      setJustifyText("");
      setJustifyFileName("");
      await loadStudentDetails();
    } finally {
      setSubmittingJustify(false);
    }
  };

  const handleCopyPix = async (inv: InvoiceRecord) => {
    if (!inv.pixCopiaECola) return;
    try {
      await navigator.clipboard.writeText(inv.pixCopiaECola);
      setCopiedId(inv.id);
      showToast(
        "Pix Copia e Cola copiado",
        "Abra o app do seu banco e cole o código para pagar instantaneamente."
      );
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      showToast("Código Pix", "Selecione o código abaixo para copiar manualmente.");
    }
  };

  const handleSimulatePixPayment = async (inv: InvoiceRecord) => {
    setPayingInvoiceId(inv.id);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/invoices/${inv.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "pago", formaPagamento: "pix" }),
        }
      );
      if (!res.ok) {
        showToast("Erro no pagamento", "Não foi possível confirmar o Pix.");
        return;
      }
      showToast(
        "Pagamento Pix confirmado!",
        `${inv.descricao} (${formatBRL(inv.valorFinal)}) foi baixada automaticamente na escola.`
      );
      await loadStudentDetails();
    } finally {
      setPayingInvoiceId(null);
    }
  };

  // Family Persona Bar + "Meus Filhos" Switcher (when family has 2+ children)
  const renderFamilySelectorBar = () => (
    <div className="space-y-3 print:hidden">
      <div className="rounded-2xl bg-amber-950 text-white p-3.5 sm:p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shrink-0 shadow-xs">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-300 truncate">
                Portal da Família • {activeSchool.nome}
              </p>
              {currentFamily && currentFamily.children.length > 1 && (
                <span className="rounded-full bg-amber-500/25 border border-amber-400/50 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 shrink-0">
                  {currentFamily.children.length} filhos
                </span>
              )}
            </div>
            <p className="text-sm font-extrabold truncate">
              {currentFamily
                ? currentFamily.guardianName
                : "Selecione uma família"}
            </p>
          </div>
        </div>

        {!isRealGuardian && families.length > 1 && (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <label
              htmlFor="family-student-select"
              className="text-xs font-semibold text-amber-200 shrink-0 hidden sm:inline"
            >
              Visualizar família:
            </label>
            <select
              id="family-student-select"
              value={currentFamily?.key ?? ""}
              onChange={(e) => {
                const fam = families.find((f) => f.key === e.target.value);
                if (fam?.children[0]) {
                  setSelectedStudentId(fam.children[0].id);
                }
              }}
              className="w-full sm:w-auto rounded-xl bg-amber-900 border border-amber-700 px-3 py-2 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer sm:max-w-[270px]"
            >
              {families.map((fam) => (
                <option key={fam.key} value={fam.key}>
                  {fam.guardianName} (
                  {fam.children.length > 1
                    ? `${fam.children.length} filhos`
                    : fam.children[0]?.nome}
                  )
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Multi-Child Switcher ("Meus Filhos") */}
      {currentFamily && currentFamily.children.length > 1 && (
        <div className="rounded-2xl bg-white border border-amber-300/90 p-3 shadow-2xs space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
              <Users className="h-3.5 w-3.5" />
              <span>Meus Filhos (selecione para ver individualmente)</span>
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {currentFamily.children.map((child) => {
              const active = child.id === currentStudent?.id;
              return (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => setSelectedStudentId(child.id)}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left border transition-all cursor-pointer ${
                    active
                      ? "bg-amber-500 text-slate-950 border-amber-600 shadow-xs"
                      : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-amber-50 hover:border-amber-300"
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold shrink-0 ${
                      active
                        ? "bg-amber-950 text-amber-300"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {getInitials(child.nome)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-extrabold truncate">
                      {child.nome}
                    </p>
                    <p
                      className={`text-[11px] font-semibold truncate ${
                        active ? "text-amber-950/80" : "text-slate-500"
                      }`}
                    >
                      {child.classroom?.nome ?? "Sem turma"} •{" "}
                      {child.classroom?.turno ?? ""}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  if (loadingBase) {
    return (
      <div className="space-y-4">
        <div className="h-20 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-36 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 w-full max-w-full overflow-x-hidden">
      {renderFamilySelectorBar()}

      {/* VIEW 1: RESUMO DO ALUNO (DASHBOARD) */}
      {activeModule === "dashboard" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
                Olá, {currentStudent?.guardianName.split(" ")[0] ?? "Responsável"}
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Acompanhe a rotina escolar de{" "}
                <strong>{currentStudent?.nome}</strong> •{" "}
                {currentStudent?.classroom?.nome ?? "Sem turma"} (
                {currentStudent?.classroom?.turno ?? "Turno padrão"})
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveModule("boletim")}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-extrabold shadow-xs cursor-pointer"
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                <span className="truncate">Ver Boletim</span>
              </button>
              {hasFinanceModule && (
                <button
                  type="button"
                  onClick={() => setActiveModule("financeiro")}
                  className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-bold shadow-2xs cursor-pointer"
                >
                  <QrCode className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span className="truncate">2ª Via Pix</span>
                </button>
              )}
            </div>
          </div>

          {/* 3 Family Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Média ({activeSchool.bimestreAtual})
                </p>
                <TrendingUp className="h-4 w-4 text-indigo-600" />
              </div>
              <p
                className={`text-3xl font-extrabold mt-2 ${
                  performance?.bimestreAverage === null ||
                  performance?.bimestreAverage === undefined
                    ? "text-slate-400"
                    : performance.bimestreAverage >= 6
                    ? "text-emerald-700"
                    : "text-rose-700"
                }`}
              >
                {loadingDetails ? "..." : formatScore(performance?.bimestreAverage)}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                {performance?.evaluatedSubjectsCount ?? 0}{" "}
                {(performance?.evaluatedSubjectsCount ?? 0) === 1
                  ? "disciplina avaliada"
                  : "disciplinas avaliadas"}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Frequência Escolar
                </p>
                <ClipboardCheck className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="text-3xl font-extrabold text-slate-950 mt-2">
                {loadingDetails
                  ? "..."
                  : `${(performance?.frequencyPct ?? 100).toFixed(0)}%`}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                {performance?.absentCount ?? 0}{" "}
                {(performance?.absentCount ?? 0) === 1 ? "falta" : "faltas"} •{" "}
                {performance?.justifiedCount ?? 0} justificadas
              </p>
            </div>

            {hasFinanceModule ? (
              <div className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Situação Financeira
                  </p>
                  <Wallet className="h-4 w-4 text-emerald-600" />
                </div>
                {openInvoices.length > 0 ? (
                  <>
                    <p className="text-2xl font-extrabold text-amber-700 mt-2">
                      {formatBRL(openInvoices[0].valorFinal)}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      {openInvoices.length}{" "}
                      {openInvoices.length === 1
                        ? "mensalidade em aberto"
                        : "mensalidades em aberto"}{" "}
                      • Venc. {formatDateBR(openInvoices[0].vencimento)}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-2xl font-extrabold text-emerald-700 mt-2">
                      Em dia
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      Nenhuma mensalidade pendente no momento
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Matrícula & Turma
                  </p>
                  <Award className="h-4 w-4 text-amber-600" />
                </div>
                <p className="text-xl font-extrabold text-slate-950 mt-2">
                  {currentStudent?.classroom?.nome ?? "Sem turma"}
                </p>
                <p className="text-xs text-slate-600 mt-1 font-mono">
                  Matrícula {currentStudent?.matricula}
                </p>
              </div>
            )}
          </div>

          {/* Open Invoice Quick Pix Highlight */}
          {hasFinanceModule && openInvoices.length > 0 && (
            <div className="rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 border border-emerald-200">
                  <QrCode className="h-3 w-3" />
                  Pix Instantâneo Disponível
                </span>
                <h2 className="text-base font-extrabold text-slate-950 mt-2">
                  {openInvoices[0].descricao} — {formatBRL(openInvoices[0].valorFinal)}
                </h2>
                <p className="text-xs text-slate-700 mt-0.5">
                  Vencimento em <strong>{formatDateBR(openInvoices[0].vencimento)}</strong> • Baixa automática assim que o pagamento é confirmado.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyPix(openInvoices[0])}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-bold shadow-xs cursor-pointer"
                >
                  {copiedId === openInvoices[0].id ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Pix Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copiar Pix Copia e Cola</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModule("financeiro")}
                  className="rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-3.5 py-2.5 text-xs font-bold cursor-pointer"
                >
                  Ver todos os boletos
                </button>
              </div>
            </div>
          )}

          {/* Recent Grades Preview */}
          <div className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">
                  Notas Recentes ({activeSchool.bimestreAtual})
                </h2>
                <p className="text-xs text-slate-600">
                  Resumo das médias lançadas pelos professores
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule("boletim")}
                className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
              >
                Abrir boletim completo →
              </button>
            </div>

            {subjectRows.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                Nenhuma nota lançada ainda para este aluno.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {subjectRows.map((row) => {
                  const currentEntry = row.bimMap.get(activeSchool.bimestreAtual);
                  const media = currentEntry?.media ?? row.finalAvg;
                  return (
                    <div
                      key={row.disciplina}
                      className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {row.disciplina === "Geral"
                            ? "Avaliação Geral"
                            : row.disciplina}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Av1: {formatScore(currentEntry?.nota1)} • Av2:{" "}
                          {formatScore(currentEntry?.nota2)}
                        </p>
                      </div>
                      <span
                        className={`text-lg font-extrabold shrink-0 ${
                          media === null
                            ? "text-slate-400"
                            : media >= 6
                            ? "text-emerald-700"
                            : "text-rose-700"
                        }`}
                      >
                        {formatScore(media)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Teacher Praise & Notes for this Student */}
          {occurrences.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs space-y-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">
                  Recados & Elogios dos Professores
                </h2>
                <p className="text-xs text-slate-600">
                  Acompanhamento pedagógico compartilhado com a família
                </p>
              </div>
              <div className="space-y-2.5">
                {occurrences.slice(0, 4).map((occ) => (
                  <div
                    key={occ.id}
                    className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                          occ.tipo === "elogio"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : occ.tipo === "atencao" || occ.tipo === "ocorrencia"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-indigo-50 text-indigo-700 border-indigo-200"
                        }`}
                      >
                        {occ.tipo === "elogio"
                          ? "Elogio"
                          : occ.tipo === "atencao"
                          ? "Ponto de Atenção"
                          : occ.tipo === "ocorrencia"
                          ? "Ocorrência"
                          : "Recado"}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {formatDateBR(occ.data)} • {occ.teacherName}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-slate-950">
                      {occ.titulo}
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {occ.descricao}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: BOLETIM & FALTAS */}
      {activeModule === "boletim" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
                Boletim & Frequência
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                {currentStudent?.nome} •{" "}
                <strong>{currentStudent?.classroom?.nome ?? "Sem turma"}</strong> •
                Ano Letivo {activeSchool.anoLetivo}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 self-start rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-bold shadow-xs cursor-pointer print:hidden"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir / Salvar PDF</span>
            </button>
          </div>

          {/* Attendance & Status Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
              <p className="text-xs font-bold uppercase text-slate-500">
                Frequência Acumulada
              </p>
              <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                {(performance?.totalClasses ?? 0) === 0
                  ? "—"
                  : `${(performance?.frequencyPct ?? 0).toFixed(1).replace(".", ",")}%`}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {(performance?.totalClasses ?? 0) === 0
                  ? "Nenhuma chamada lançada ainda"
                  : `${performance?.totalClasses} ${
                      performance?.totalClasses === 1
                        ? "aula registrada"
                        : "aulas registradas"
                    }`}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
              <p className="text-xs font-bold uppercase text-slate-500">
                Faltas Registradas
              </p>
              <p className="text-2xl font-extrabold text-slate-950 mt-1">
                {performance?.absentCount ?? 0}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {performance?.justifiedCount ?? 0} faltas justificadas
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
              <p className="text-xs font-bold uppercase text-slate-500">
                Situação Pedagógica
              </p>
              <div className="mt-2">
                {performance?.pedagogicalStatus === "atencao" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-3 py-1 text-xs font-bold">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Ponto de Atenção
                  </span>
                ) : performance?.pedagogicalStatus === "destaque" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 text-xs font-bold">
                    <Award className="h-3.5 w-3.5" />
                    Destaque
                  </span>
                ) : performance?.pedagogicalStatus === "pendente" || !performance ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 px-3 py-1 text-xs font-bold">
                    <BookOpen className="h-3.5 w-3.5" />
                    Aguardando notas
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1 text-xs font-bold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Regular
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 4-Bimestre Table (Desktop & Print) + Mobile Cards */}
          <div className="rounded-2xl bg-white border border-slate-300/80 shadow-2xs overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Médias por Bimestre
              </h2>
            </div>
            {subjectRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Nenhuma nota lançada até o momento.
              </div>
            ) : (
              <>
                {/* Mobile-Friendly Cards (no horizontal scroll!) */}
                <div className="sm:hidden divide-y divide-slate-200 print:hidden">
                  {subjectRows.map((row) => (
                    <div key={row.disciplina} className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-extrabold text-slate-950">
                          {row.disciplina === "Geral"
                            ? "Avaliação Geral (Regente)"
                            : row.disciplina}
                        </p>
                        {row.finalAvg === null ? (
                          <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-[11px] font-bold">
                            Pendente
                          </span>
                        ) : row.finalAvg >= 6 ? (
                          <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold">
                            Média {formatScore(row.finalAvg)}
                          </span>
                        ) : (
                          <span className="rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold">
                            Atenção • {formatScore(row.finalAvg)}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {BIMESTRES.map((b) => {
                          const m = row.bimMap.get(b)?.media ?? null;
                          return (
                            <div
                              key={b}
                              className="rounded-xl bg-slate-50 border border-slate-200 py-2 px-1.5 text-center"
                            >
                              <p className="text-[10px] font-bold text-slate-500">
                                {b.replace(" Bimestre", " Bim")}
                              </p>
                              <p
                                className={`text-sm font-extrabold mt-0.5 ${
                                  m === null
                                    ? "text-slate-400"
                                    : m >= 6
                                    ? "text-slate-950"
                                    : "text-rose-700"
                                }`}
                              >
                                {formatScore(m)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop & Print Official Table */}
                <div className="hidden sm:block print:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                        <th className="py-3 px-5">Disciplina</th>
                        {BIMESTRES.map((b) => (
                          <th key={b} className="py-3 px-3 text-center">
                            {b.replace(" Bimestre", " Bim")}
                          </th>
                        ))}
                        <th className="py-3 px-3 text-center">Média</th>
                        <th className="py-3 px-5 text-center">Situação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {subjectRows.map((row) => (
                        <tr key={row.disciplina} className="hover:bg-slate-50/70">
                          <td className="py-3 px-5 font-bold text-slate-900">
                            {row.disciplina === "Geral"
                              ? "Avaliação Geral (Regente)"
                              : row.disciplina}
                          </td>
                          {BIMESTRES.map((b) => {
                            const m = row.bimMap.get(b)?.media ?? null;
                            return (
                              <td
                                key={b}
                                className={`py-3 px-3 text-center font-semibold ${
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
                          <td className="py-3 px-3 text-center">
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
                          <td className="py-3 px-5 text-center">
                            {row.finalAvg === null ? (
                              <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-[11px] font-bold">
                                Pendente
                              </span>
                            ) : row.finalAvg >= 6 ? (
                              <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold">
                                Na média
                              </span>
                            ) : (
                              <span className="rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold">
                                Atenção
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Detailed Breakdown by Bimestre */}
          {subjectRows.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-300/80 shadow-2xs overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Detalhamento de Avaliações
                </h2>
                <div className="flex flex-wrap gap-1 print:hidden">
                  {BIMESTRES.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setDetailBimestre(b)}
                      className={`rounded-lg px-2 sm:px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                        detailBimestre === b
                          ? "bg-amber-500 text-slate-950 border-amber-500"
                          : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      {b.replace(" Bimestre", " Bim")}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mobile Cards for Detailed Breakdown */}
              <div className="sm:hidden divide-y divide-slate-200">
                {subjectRows.map((row) => {
                  const entry = row.bimMap.get(detailBimestre);
                  return (
                    <div key={row.disciplina} className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-slate-950 truncate">
                          {row.disciplina === "Geral"
                            ? "Avaliação Geral"
                            : row.disciplina}
                        </p>
                        <span className="text-xs font-extrabold text-indigo-700 shrink-0">
                          Média: {formatScore(entry?.media)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                        <div className="rounded-lg bg-slate-50 border border-slate-200 py-1.5">
                          <p className="text-[10px] font-bold text-slate-500">Av. 1</p>
                          <p className="font-bold text-slate-900">{formatScore(entry?.nota1)}</p>
                        </div>
                        <div className="rounded-lg bg-slate-50 border border-slate-200 py-1.5">
                          <p className="text-[10px] font-bold text-slate-500">Av. 2</p>
                          <p className="font-bold text-slate-900">{formatScore(entry?.nota2)}</p>
                        </div>
                        <div className="rounded-lg bg-amber-50/70 border border-amber-200 py-1.5">
                          <p className="text-[10px] font-bold text-amber-700">Rec.</p>
                          <p className="font-bold text-amber-900">{formatScore(entry?.recuperacao)}</p>
                        </div>
                      </div>
                      {entry?.observacao && (
                        <p className="text-[11px] text-slate-600 break-words">
                          {entry.observacao}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 font-bold uppercase text-slate-500">
                    <th className="py-2.5 px-5">Disciplina</th>
                    <th className="py-2.5 px-3 text-center">Av. 1</th>
                    <th className="py-2.5 px-3 text-center">Av. 2</th>
                    <th className="py-2.5 px-3 text-center">Rec.</th>
                    <th className="py-2.5 px-3 text-center">Média</th>
                    <th className="py-2.5 px-5">Observação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {subjectRows.map((row) => {
                    const entry = row.bimMap.get(detailBimestre);
                    return (
                      <tr key={row.disciplina}>
                        <td className="py-2.5 px-5 font-bold text-slate-900">
                          {row.disciplina === "Geral"
                            ? "Avaliação Geral"
                            : row.disciplina}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-700">
                          {formatScore(entry?.nota1)}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-700">
                          {formatScore(entry?.nota2)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-amber-700">
                          {formatScore(entry?.recuperacao)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-extrabold text-slate-950">
                          {formatScore(entry?.media)}
                        </td>
                        <td className="py-2.5 px-5 text-slate-500">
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
          {/* Attendance History by Date + Justify Absence (P3-1) */}
          <div className="rounded-2xl bg-white border border-slate-300/80 shadow-2xs overflow-hidden print:hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Frequência por Data ({attendanceHistory.length})
              </h2>
              <span className="text-[11px] text-slate-500">
                Faltas podem ser justificadas diretamente por aqui
              </span>
            </div>
            {attendanceHistory.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Nenhuma chamada registrada ainda para este aluno.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto">
                {attendanceHistory.map((rec) => (
                  <div
                    key={rec.id}
                    className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">
                        {formatDateBR(rec.date)} •{" "}
                        {rec.disciplina === "Geral" ? "Chamada Geral" : rec.disciplina}
                      </p>
                      {rec.observacao && (
                        <p className="text-[11px] text-slate-600 mt-0.5 break-words">
                          {rec.observacao}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                          rec.status === "presente"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : rec.status === "justificada"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-rose-50 text-rose-700 border-rose-200"
                        }`}
                      >
                        {rec.status === "presente"
                          ? "Presente"
                          : rec.status === "justificada"
                          ? "Justificada"
                          : "Falta"}
                      </span>
                      {rec.status === "falta" && (
                        <button
                          type="button"
                          onClick={() => {
                            setJustifyRecord({
                              id: rec.id,
                              date: rec.date,
                              disciplina: rec.disciplina,
                            });
                            setJustifyText("");
                            setJustifyFileName("");
                          }}
                          className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          Justificar Falta
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {justifyRecord && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
              <div className="w-full max-w-md rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 bg-slate-50 border-b border-slate-200">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-950">
                      Justificar Falta
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      {formatDateBR(justifyRecord.date)} •{" "}
                      {justifyRecord.disciplina === "Geral"
                        ? "Chamada Geral"
                        : justifyRecord.disciplina}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setJustifyRecord(null)}
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <form onSubmit={handleSubmitJustify} className="p-5 space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Motivo da ausência *
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={justifyText}
                      onChange={(e) => setJustifyText(e.target.value)}
                      placeholder="Ex: Consulta médica / atestado pediátrico..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Anexar atestado / documento (opcional)
                    </label>
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={(e) =>
                        setJustifyFileName(e.target.files?.[0]?.name ?? "")
                      }
                      className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-indigo-700 hover:file:bg-indigo-100"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setJustifyRecord(null)}
                      className="rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={submittingJustify}
                      className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      {submittingJustify ? "Enviando..." : "Enviar Justificativa"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: BOLETOS & PIX */}
      {activeModule === "financeiro" && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
              Boletos & Pix (2ª Via)
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Copie o código Pix em 1 clique sem precisar ligar para a secretaria.
            </p>
          </div>

          {/* Open / Overdue Invoices */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Em Aberto ({openInvoices.length})
            </h2>
            {openInvoices.length === 0 ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 flex items-center gap-3 text-emerald-900">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold">
                    Todas as mensalidades estão em dia!
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    Não há nenhuma cobrança pendente para {currentStudent?.nome}.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {openInvoices.map((inv) => {
                  const isOverdue = inv.status === "atrasado";
                  return (
                    <div
                      key={inv.id}
                      className={`rounded-2xl bg-white border p-5 shadow-2xs space-y-4 ${
                        isOverdue ? "border-rose-300" : "border-slate-300/80"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                              isOverdue
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-indigo-50 text-indigo-700 border-indigo-200"
                            }`}
                          >
                            {isOverdue ? (
                              <AlertTriangle className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            {isOverdue ? "Em atraso" : "A vencer"}
                          </span>
                          <h3 className="text-base font-extrabold text-slate-950 mt-2">
                            {inv.descricao}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Vencimento: <strong>{formatDateBR(inv.vencimento)}</strong>
                          </p>
                        </div>
                        <p className="text-xl font-extrabold text-slate-950">
                          {formatBRL(inv.valorFinal)}
                        </p>
                      </div>

                      {inv.pixCopiaECola && (
                        <div className="rounded-xl bg-slate-900 text-emerald-300 font-mono text-[10px] p-3 break-all leading-relaxed">
                          {inv.pixCopiaECola}
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyPix(inv)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 sm:py-2 text-xs font-bold cursor-pointer"
                        >
                          {copiedId === inv.id ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Copiado!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copiar Pix Copia e Cola</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={payingInvoiceId === inv.id}
                          onClick={() => handleSimulatePixPayment(inv)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 sm:py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {payingInvoiceId === inv.id
                              ? "Confirmando..."
                              : "Simular Pagamento Pix"}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Paid History */}
          <div className="rounded-2xl bg-white border border-slate-300/80 shadow-2xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Histórico de Pagamentos ({paidInvoices.length})
              </h2>
            </div>
            {paidInvoices.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Nenhum pagamento confirmado ainda.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {paidInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {inv.descricao}
                      </p>
                      <p className="text-xs text-slate-500">
                        Pago em {formatDateBR(inv.pagoEm)} •{" "}
                        {inv.formaPagamento?.toUpperCase() ?? "PIX"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      <span className="text-sm font-extrabold text-slate-900">
                        {formatBRL(inv.valorFinal)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold">
                        <CheckCircle2 className="h-3 w-3" />
                        Pago
                      </span>
                      <button
                        type="button"
                        onClick={() => setReceiptInvoice(inv)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 cursor-pointer"
                      >
                        <Printer className="h-3 w-3 text-indigo-600" />
                        <span>Recibo / PDF</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-slate-100 border border-slate-300/70 px-4 py-2.5 flex items-center gap-2.5 text-xs text-slate-700">
            <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Garantia Lei 9.870/99:</strong> O acesso ao boletim, notas e atividades do aluno permanece sempre liberado independentemente da situação financeira.
            </span>
          </div>

          {/* Printable Receipt Modal (P1-4) */}
          {receiptInvoice && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs print:bg-white print:p-0">
              <div className="report-card-printable w-full max-w-lg rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 bg-slate-50 border-b border-slate-200 print:hidden">
                  <h3 className="text-sm font-extrabold text-slate-950">
                    Comprovante de Pagamento
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Imprimir / PDF</span>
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

                <div className="p-6 space-y-5">
                  <div className="border-b border-slate-200 pb-4 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                        Recibo Oficial de Mensalidade
                      </p>
                      <h4 className="text-lg font-extrabold text-slate-950 mt-0.5">
                        {activeSchool.nome}
                      </h4>
                      <p className="text-xs text-slate-600">{activeSchool.cidade}</p>
                    </div>
                    <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-extrabold text-emerald-700">
                      QUITADO
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Nº do Recibo
                      </p>
                      <p className="font-mono font-bold text-slate-900 mt-0.5">
                        #REC-{receiptInvoice.id.slice(-6).toUpperCase()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Data do Pagamento
                      </p>
                      <p className="font-bold text-slate-900 mt-0.5">
                        {formatDateBR(receiptInvoice.pagoEm)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Aluno
                      </p>
                      <p className="font-bold text-slate-900 mt-0.5">
                        {currentStudent?.nome}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Matrícula {currentStudent?.matricula} •{" "}
                        {currentStudent?.classroom?.nome ?? "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Responsável Financeiro
                      </p>
                      <p className="font-bold text-slate-900 mt-0.5">
                        {receiptInvoice.financialGuardianName}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Referência:</span>
                      <span className="font-bold text-slate-900">
                        {receiptInvoice.descricao} ({receiptInvoice.competencia})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Forma de pagamento:</span>
                      <span className="font-bold text-slate-900 uppercase">
                        {receiptInvoice.formaPagamento ?? "PIX"}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
                      <span className="font-extrabold text-slate-900">
                        Valor Pago:
                      </span>
                      <span className="font-extrabold text-emerald-700">
                        {formatBRL(receiptInvoice.valorFinal)}
                      </span>
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-500 text-center pt-2 border-t border-slate-200">
                    Documento gerado eletronicamente por {activeSchool.nome} • Válido como comprovante de quitação.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 4: COMUNICADOS */}
      {activeModule === "comunicados" && (
        <div className="space-y-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
              Comunicados da Escola
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Avisos oficiais organizados para a turma de{" "}
              <strong>{currentStudent?.nome}</strong>, sem ruído de grupos.
            </p>
          </div>

          {generalAnnouncements.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-300/80 p-8 text-center text-sm text-slate-500">
              Nenhum comunicado publicado no momento.
            </div>
          ) : (
            <div className="space-y-4">
              {generalAnnouncements.map((item) => {
                const isRead = Boolean(item.myResponse?.readAt);
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl bg-white border p-5 shadow-2xs space-y-3 ${
                      !isRead ? "border-amber-300 ring-1 ring-amber-100" : "border-slate-300/80"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold">
                          <Megaphone className="h-3 w-3" />
                          {item.targetClassroomName}
                        </span>
                        {item.urgente && (
                          <span className="rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold">
                            Urgente
                          </span>
                        )}
                        {item.eventDate && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5 text-[11px] font-semibold">
                            <Calendar className="h-3 w-3" />
                            {formatDateBR(item.eventDate)}
                          </span>
                        )}
                      </div>

                      {isRead ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold">
                          <CheckCircle2 className="h-3 w-3" />
                          Leitura confirmada
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[11px] font-bold">
                          Novo aviso
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-slate-950">
                      {item.titulo}
                    </h3>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {item.conteudo}
                    </p>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">
                        Enviado por {item.createdBy}
                      </span>
                      {!isRead && (
                        <button
                          type="button"
                          disabled={respondingId === item.id}
                          onClick={() => handleRespondAnnouncement(item, "read")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>
                            {respondingId === item.id
                              ? "Confirmando..."
                              : "Confirmar leitura"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 5: AUTORIZAÇÕES DIGITAIS */}
      {activeModule === "autorizacoes" && (
        <div className="space-y-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
              Autorizações Digitais
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Assine autorizações de passeios e atividades extras para{" "}
              <strong>{currentStudent?.nome}</strong> em 1 clique — sem bilhetes de papel.
            </p>
          </div>

          {authRequests.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-300/80 p-8 text-center text-sm text-slate-500">
              Nenhuma autorização pendente ou registrada no momento.
            </div>
          ) : (
            <div className="space-y-4">
              {authRequests.map((item) => {
                const status = item.myResponse?.authStatus ?? null;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl bg-white border p-5 shadow-2xs space-y-4 ${
                      status === null
                        ? "border-amber-300 ring-1 ring-amber-100"
                        : "border-slate-300/80"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold">
                          <FileSignature className="h-3 w-3" />
                          Autorização
                        </span>
                        {item.eventDate && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold">
                            <Calendar className="h-3 w-3" />
                            Data: {formatDateBR(item.eventDate)}
                          </span>
                        )}
                      </div>

                      {status === "autorizado" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-0.5 text-xs font-bold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Autorizado digitalmente
                        </span>
                      ) : status === "recusado" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-3 py-0.5 text-xs font-bold">
                          <XCircle className="h-3.5 w-3.5" />
                          Não autorizado
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 text-amber-900 px-3 py-0.5 text-xs font-bold">
                          Aguardando assinatura
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-base font-extrabold text-slate-950">
                        {item.titulo}
                      </h3>
                      <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                        {item.conteudo}
                      </p>
                    </div>

                    {status ? (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                        <div>
                          Assinado por{" "}
                          <strong>
                            {item.myResponse?.signedBy ?? currentStudent?.guardianName}
                          </strong>
                          {item.myResponse?.signedAt
                            ? ` em ${new Date(item.myResponse.signedAt).toLocaleString("pt-BR")}`
                            : ""}
                          {item.myResponse?.observacao && (
                            <p className="italic text-slate-600 mt-0.5">
                              Obs.: {item.myResponse.observacao}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={respondingId === item.id}
                          onClick={() =>
                            handleRespondAnnouncement(
                              item,
                              status === "autorizado" ? "decline" : "authorize"
                            )
                          }
                          className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
                        >
                          Alterar decisão
                        </button>
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-slate-100 space-y-3">
                        <input
                          type="text"
                          value={authNotes[item.id] ?? ""}
                          onChange={(e) =>
                            setAuthNotes((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="Observação opcional (ex: alergia alimentar, telefone de emergência)..."
                          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
                          <button
                            type="button"
                            disabled={respondingId === item.id}
                            onClick={() =>
                              handleRespondAnnouncement(item, "authorize")
                            }
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-3 sm:py-2.5 text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Assinar e Autorizar</span>
                          </button>
                          <button
                            type="button"
                            disabled={respondingId === item.id}
                            onClick={() =>
                              handleRespondAnnouncement(item, "decline")
                            }
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-4 py-3 sm:py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>Não Autorizar</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* POPUP DE NOVOS RECADOS / AVISOS (com opção "Não mostrar novamente") */}
      {showNoticePopup && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs print:hidden">
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            {/* Popup Header */}
            <div className="px-5 py-4 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shrink-0 shadow-xs">
                  <BellRing className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-950 truncate">
                    {popupItems.length === 1
                      ? "Novo recado da escola"
                      : `${popupItems.length} novos recados para você`}
                  </h2>
                  <p className="text-[11px] font-semibold text-amber-900 truncate">
                    {currentStudent?.nome} • {activeSchool.nome}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => closeNoticePopup()}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-amber-100 cursor-pointer shrink-0"
                aria-label="Fechar aviso"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Popup Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
              {popupItems.map((item) => (
                <div
                  key={item.uid}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                        item.kind === "autorizacao"
                          ? "bg-amber-100 text-amber-900 border-amber-200"
                          : item.kind === "recado"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-indigo-50 text-indigo-700 border-indigo-200"
                      }`}
                    >
                      {item.kind === "autorizacao"
                        ? "Autorização pendente"
                        : item.kind === "recado"
                        ? "Recado do professor"
                        : "Comunicado"}
                    </span>
                    {item.urgente && (
                      <span className="rounded-full bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-bold">
                        Urgente
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-extrabold text-slate-950 leading-snug">
                    {item.titulo}
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {item.texto}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {item.meta}
                  </p>

                  {item.kind === "comunicado" && item.announcement && (
                    <div className="pt-1">
                      <button
                        type="button"
                        disabled={respondingId === item.id}
                        onClick={() =>
                          handleRespondAnnouncement(item.announcement!, "read")
                        }
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Confirmar leitura</span>
                      </button>
                    </div>
                  )}

                  {item.kind === "autorizacao" && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          closeNoticePopup();
                          setActiveModule("autorizacoes");
                        }}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                      >
                        <FileSignature className="h-3.5 w-3.5" />
                        <span>Ir para Assinar Autorização</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Popup Footer with "Não mostrar novamente" */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dontShowAgainChecked}
                  onChange={(e) => setDontShowAgainChecked(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
                <span>Não mostrar estes recados novamente</span>
              </label>

              <button
                type="button"
                onClick={() => closeNoticePopup()}
                className="w-full sm:w-auto rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
              >
                Entendi, fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
