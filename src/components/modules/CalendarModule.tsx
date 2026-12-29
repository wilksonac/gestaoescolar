"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Settings2,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import {
  CalendarCategoryColor,
  CalendarCategoryItem,
  CalendarEventCategory,
  CalendarEventRecord,
  ClassroomRecord,
  DEFAULT_CALENDAR_CATEGORIES,
} from "@/lib/academic";

const COLOR_STYLES: Record<
  CalendarCategoryColor,
  { name: string; badge: string; dot: string; pill: string }
> = {
  indigo: {
    name: "Índigo",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dot: "bg-indigo-600",
    pill: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  amber: {
    name: "Âmbar",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
    pill: "bg-amber-100 text-amber-900 border-amber-200",
  },
  emerald: {
    name: "Esmeralda",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-600",
    pill: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  teal: {
    name: "Azul-petróleo",
    badge: "bg-teal-50 text-teal-700 border-teal-200",
    dot: "bg-teal-600",
    pill: "bg-teal-100 text-teal-800 border-teal-200",
  },
  rose: {
    name: "Rosa / Vermelho",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    dot: "bg-rose-600",
    pill: "bg-rose-100 text-rose-800 border-rose-200",
  },
  purple: {
    name: "Roxo",
    badge: "bg-purple-50 text-purple-700 border-purple-200",
    dot: "bg-purple-600",
    pill: "bg-purple-100 text-purple-800 border-purple-200",
  },
  sky: {
    name: "Azul-celeste",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
    dot: "bg-sky-600",
    pill: "bg-sky-100 text-sky-800 border-sky-200",
  },
  orange: {
    name: "Laranja",
    badge: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500",
    pill: "bg-orange-100 text-orange-800 border-orange-200",
  },
};

type PublicoGroupKey =
  | "todas"
  | "infantil"
  | "fund1"
  | "fund2"
  | "medio"
  | "professores"
  | "financeiro";

const PUBLICO_GROUPS: {
  key: PublicoGroupKey;
  label: string;
  etapaFilter?: string;
  supportsClassrooms: boolean;
}[] = [
  { key: "todas", label: "Todas as turmas", supportsClassrooms: true },
  {
    key: "infantil",
    label: "Educação Infantil",
    etapaFilter: "infantil",
    supportsClassrooms: true,
  },
  {
    key: "fund1",
    label: "Ensino Fundamental I",
    etapaFilter: "fund1",
    supportsClassrooms: true,
  },
  {
    key: "fund2",
    label: "Ensino Fundamental II",
    etapaFilter: "fund2",
    supportsClassrooms: true,
  },
  {
    key: "medio",
    label: "Ensino Médio",
    etapaFilter: "medio",
    supportsClassrooms: true,
  },
  {
    key: "professores",
    label: "Somente Professores",
    supportsClassrooms: false,
  },
  {
    key: "financeiro",
    label: "Responsáveis Financeiros",
    supportsClassrooms: false,
  },
];

function slugifyCategoryKey(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function getEasterSunday(year: number): Date {
  // Anonymous Gregorian algorithm (Meeus/Jones/Butcher)
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month, day);
}

function addDaysIso(base: Date, offsetDays: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays);
  return toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
}

function getBrazilNationalHolidays(
  year: number,
  schoolId: string
): CalendarEventRecord[] {
  const easter = getEasterSunday(year);
  const items: { iso: string; titulo: string; detalhe: string }[] = [
    { iso: `${year}-01-01`, titulo: "Confraternização Universal", detalhe: "Feriado Nacional" },
    { iso: addDaysIso(easter, -48), titulo: "Segunda de Carnaval", detalhe: "Ponto Facultativo Nacional" },
    { iso: addDaysIso(easter, -47), titulo: "Carnaval", detalhe: "Ponto Facultativo Nacional" },
    { iso: addDaysIso(easter, -2), titulo: "Sexta-Feira Santa", detalhe: "Feriado Nacional" },
    { iso: toIsoDate(easter.getFullYear(), easter.getMonth(), easter.getDate()), titulo: "Páscoa", detalhe: "Data Comemorativa Nacional" },
    { iso: `${year}-04-21`, titulo: "Tiradentes", detalhe: "Feriado Nacional" },
    { iso: `${year}-05-01`, titulo: "Dia do Trabalho", detalhe: "Feriado Nacional" },
    { iso: addDaysIso(easter, 60), titulo: "Corpus Christi", detalhe: "Ponto Facultativo Nacional" },
    { iso: `${year}-09-07`, titulo: "Independência do Brasil", detalhe: "Feriado Nacional" },
    { iso: `${year}-10-12`, titulo: "Nossa Senhora Aparecida", detalhe: "Feriado Nacional" },
    { iso: `${year}-11-02`, titulo: "Finados", detalhe: "Feriado Nacional" },
    { iso: `${year}-11-15`, titulo: "Proclamação da República", detalhe: "Feriado Nacional" },
    { iso: `${year}-11-20`, titulo: "Dia da Consciência Negra", detalhe: "Feriado Nacional" },
    { iso: `${year}-12-25`, titulo: "Natal", detalhe: "Feriado Nacional" },
  ];

  return items.map((item) => ({
    id: `holiday-br-${item.iso}`,
    schoolId,
    titulo: item.titulo,
    data: item.iso,
    horario: "Dia inteiro",
    tipo: "feriado",
    publico: "Toda a escola",
    detalhe: item.detalhe,
    createdBy: "Calendário Nacional",
  }));
}

export function CalendarModule() {
  const { role, activeSchool, showToast } = useRole();

  const [events, setEvents] = useState<CalendarEventRecord[]>([]);
  const [categories, setCategories] = useState<CalendarCategoryItem[]>(
    DEFAULT_CALENDAR_CATEGORIES
  );
  const [classrooms, setClassrooms] = useState<ClassroomRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [categoryFilter, setCategoryFilter] = useState<
    "todos" | CalendarEventCategory
  >("todos");

  // Monthly calendar view state
  const todayIso = useMemo(() => getTodayIso(), []);
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Create Modal
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [titulo, setTitulo] = useState<string>("");
  const [data, setData] = useState<string>(todayIso);
  const [horario, setHorario] = useState<string>("08h00 às 12h00");
  const [tipo, setTipo] = useState<CalendarEventCategory>("pedagogico");
  const [publicoGroup, setPublicoGroup] = useState<PublicoGroupKey>("todas");
  const [selectedClassroomIds, setSelectedClassroomIds] = useState<string[]>([]);
  const [detalhe, setDetalhe] = useState<string>("");

  // Manage Categories Modal
  const [categoriesModalOpen, setCategoriesModalOpen] = useState<boolean>(false);
  const [newCatLabel, setNewCatLabel] = useState<string>("");
  const [newCatColor, setNewCatColor] = useState<CalendarCategoryColor>("indigo");
  const [savingCategories, setSavingCategories] = useState<boolean>(false);

  const canCreate = role === "direcao";
  const canDelete = role === "direcao";
  const canManageCategories = role === "direcao";

  const categoryMetaMap = useMemo(() => {
    const map = new Map<
      string,
      { label: string; badge: string; dot: string; pill: string }
    >();
    for (const c of categories) {
      const style = COLOR_STYLES[c.color] ?? COLOR_STYLES.indigo;
      map.set(c.key, {
        label: c.label,
        badge: style.badge,
        dot: style.dot,
        pill: style.pill,
      });
    }
    return map;
  }, [categories]);

  const getCategoryMeta = useCallback(
    (key: string) => {
      const found = categoryMetaMap.get(key);
      if (found) return found;
      if (key === "feriado") {
        return { label: "Feriado", ...COLOR_STYLES.rose };
      }
      return {
        label: key.charAt(0).toUpperCase() + key.slice(1),
        ...COLOR_STYLES.emerald,
      };
    },
    [categoryMetaMap]
  );

  const loadEvents = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback") return;
    setLoading(true);
    try {
      const requests: Promise<Response>[] = [
        fetch(`/api/schools/${activeSchool.id}/calendar`, {
          cache: "no-store",
        }),
      ];
      if (canCreate) {
        requests.push(
          fetch(`/api/schools/${activeSchool.id}/classrooms`, {
            cache: "no-store",
          })
        );
      }
      const [calRes, classRes] = await Promise.all(requests);
      if (calRes?.ok) {
        const json = await calRes.json();
        setEvents(json.events ?? []);
        if (Array.isArray(json.categories) && json.categories.length > 0) {
          setCategories(json.categories);
          setTipo((prev) =>
            json.categories.some((c: CalendarCategoryItem) => c.key === prev)
              ? prev
              : json.categories[0].key
          );
        }
      }
      if (classRes?.ok) {
        const cJson = await classRes.json();
        setClassrooms(Array.isArray(cJson.classrooms) ? cJson.classrooms : []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeSchool.id, canCreate]);

  const activePublicoGroupMeta = useMemo(
    () =>
      PUBLICO_GROUPS.find((g) => g.key === publicoGroup) ?? PUBLICO_GROUPS[0],
    [publicoGroup]
  );

  const filteredClassroomsForGroup = useMemo(() => {
    if (!activePublicoGroupMeta.supportsClassrooms) return [];
    if (!activePublicoGroupMeta.etapaFilter) return classrooms;
    return classrooms.filter(
      (c) => c.etapa === activePublicoGroupMeta.etapaFilter
    );
  }, [classrooms, activePublicoGroupMeta]);

  const toggleClassroomSelection = (classroomId: string) => {
    setSelectedClassroomIds((prev) =>
      prev.includes(classroomId)
        ? prev.filter((id) => id !== classroomId)
        : [...prev, classroomId]
    );
  };

  const persistCategories = async (nextCategories: CalendarCategoryItem[]) => {
    setSavingCategories(true);
    try {
      const res = await fetch(`/api/schools/${activeSchool.id}/calendar`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categories: nextCategories }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(
          "Erro ao salvar categorias",
          err.error ?? "Não foi possível atualizar as categorias."
        );
        return false;
      }
      const json = await res.json();
      const updated: CalendarCategoryItem[] =
        json.categories ?? nextCategories;
      setCategories(updated);
      if (
        categoryFilter !== "todos" &&
        !updated.some((c) => c.key === categoryFilter)
      ) {
        setCategoryFilter("todos");
      }
      if (!updated.some((c) => c.key === tipo) && updated[0]) {
        setTipo(updated[0].key);
      }
      return true;
    } finally {
      setSavingCategories(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newCatLabel.trim();
    if (!label) return;
    const key = slugifyCategoryKey(label);
    if (!key) {
      showToast("Nome inválido", "Informe um nome válido para a categoria.");
      return;
    }
    if (categories.some((c) => c.key === key)) {
      showToast("Categoria já existe", `Já existe uma categoria "${label}".`);
      return;
    }
    const ok = await persistCategories([
      ...categories,
      { key, label, color: newCatColor },
    ]);
    if (ok) {
      setNewCatLabel("");
      setTipo(key);
      showToast("Categoria criada", `"${label}" adicionada ao calendário.`);
    }
  };

  const handleDeleteCategory = async (cat: CalendarCategoryItem) => {
    if (categories.length <= 1) {
      showToast(
        "Ação bloqueada",
        "Mantenha pelo menos uma categoria cadastrada."
      );
      return;
    }
    if (!window.confirm(`Excluir a categoria "${cat.label}"?`)) return;
    const next = categories.filter((c) => c.key !== cat.key);
    const ok = await persistCategories(next);
    if (ok) {
      showToast("Categoria excluída", `"${cat.label}" foi removida.`);
    }
  };

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const allEvents = useMemo(() => {
    const customHolidayDates = new Set(
      events.filter((ev) => ev.tipo === "feriado").map((ev) => ev.data)
    );
    const years = [viewYear - 1, viewYear, viewYear + 1];
    const nationalHolidays = years
      .flatMap((y) => getBrazilNationalHolidays(y, activeSchool.id))
      .filter((h) => !customHolidayDates.has(h.data));

    return [...events, ...nationalHolidays].sort((a, b) =>
      a.data.localeCompare(b.data)
    );
  }, [events, viewYear, activeSchool.id]);

  const filteredEvents = useMemo(() => {
    return allEvents.filter((ev) => {
      if (categoryFilter !== "todos" && ev.tipo !== categoryFilter) {
        return false;
      }
      if (
        role === "responsavel" &&
        ev.publico.toLowerCase().includes("professores")
      ) {
        return false;
      }
      return true;
    });
  }, [allEvents, categoryFilter, role]);

  // Index events by YYYY-MM-DD
  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventRecord[]>();
    for (const ev of filteredEvents) {
      const list = map.get(ev.data) ?? [];
      list.push(ev);
      map.set(ev.data, list);
    }
    return map;
  }, [filteredEvents]);

  // Build 42-cell (or 35-cell) calendar grid for viewYear / viewMonth
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDayOfMonth.getDay(); // 0=Sun..6=Sat
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: {
      iso: string;
      day: number;
      inCurrentMonth: boolean;
    }[] = [];

    // Leading days from previous month
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevDate = new Date(viewYear, viewMonth - 1, d);
      cells.push({
        iso: toIsoDate(prevDate.getFullYear(), prevDate.getMonth(), d),
        day: d,
        inCurrentMonth: false,
      });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        iso: toIsoDate(viewYear, viewMonth, d),
        day: d,
        inCurrentMonth: true,
      });
    }

    // Trailing days to complete the last week
    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      const nextDate = new Date(viewYear, viewMonth + 1, nextDay);
      cells.push({
        iso: toIsoDate(nextDate.getFullYear(), nextDate.getMonth(), nextDay),
        day: nextDay,
        inCurrentMonth: false,
      });
      nextDay += 1;
    }

    return cells;
  }, [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;

  const monthEvents = useMemo(
    () => filteredEvents.filter((ev) => ev.data.startsWith(monthPrefix)),
    [filteredEvents, monthPrefix]
  );

  const sidePanelEvents = useMemo(() => {
    if (selectedDate) {
      return eventsByDate.get(selectedDate) ?? [];
    }
    return monthEvents.length > 0 ? monthEvents : filteredEvents.slice(0, 6);
  }, [selectedDate, eventsByDate, monthEvents, filteredEvents]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
    setSelectedDate(null);
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
    setSelectedDate(null);
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayIso);
  };

  const jumpToEvent = (ev: CalendarEventRecord) => {
    const [y, m] = ev.data.split("-").map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
    setSelectedDate(ev.data);
  };

  const openNewEventModal = (presetDate?: string) => {
    setData(presetDate ?? selectedDate ?? todayIso);
    setTitulo("");
    setDetalhe("");
    setPublicoGroup("todas");
    setSelectedClassroomIds([]);
    if (!categories.some((c) => c.key === tipo) && categories[0]) {
      setTipo(categories[0].key);
    }
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim() || !data) return;
    setSaving(true);
    try {
      const chosenNames = filteredClassroomsForGroup
        .filter((c) => selectedClassroomIds.includes(c.id))
        .map((c) => c.nome);
      const resolvedPublico =
        chosenNames.length > 0
          ? chosenNames.join(", ")
          : activePublicoGroupMeta.label;

      const res = await fetch(`/api/schools/${activeSchool.id}/calendar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: titulo.trim(),
          data,
          horario: horario.trim() || null,
          tipo,
          publico: resolvedPublico,
          detalhe: detalhe.trim() || null,
          createdBy: "Direção Pedagógica",
        }),
      });
      if (!res.ok) {
        showToast("Erro ao salvar", "Não foi possível adicionar o evento.");
        return;
      }
      setModalOpen(false);
      const [y, m] = data.split("-").map(Number);
      if (y && m) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
      setSelectedDate(data);
      showToast(
        "Evento adicionado",
        "O calendário foi atualizado para toda a escola."
      );
      await loadEvents();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ev: CalendarEventRecord) => {
    if (!window.confirm(`Remover "${ev.titulo}" do calendário?`)) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/schools/${activeSchool.id}/calendar/${ev.id}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        showToast("Evento removido", `${ev.titulo} foi excluído.`);
        await loadEvents();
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
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 border border-indigo-200">
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Agenda Sincronizada • {activeSchool.nome}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-2 tracking-tight">
            Calendário Escolar
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            {role === "direcao"
              ? "Navegue pelos meses e clique em qualquer dia para visualizar compromissos ou adicionar eventos sincronizados com toda a escola."
              : "Acompanhe as provas, reuniões, eventos e feriados publicados pela escola."}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => openNewEventModal()}
            className="inline-flex items-center gap-2 self-start rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-bold shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Evento</span>
          </button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryFilter("todos")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
            categoryFilter === "todos"
              ? "bg-slate-900 text-white border-slate-900"
              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
          }`}
        >
          Todos
        </button>
        {categories.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setCategoryFilter(cat.key)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
              categoryFilter === cat.key
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                (COLOR_STYLES[cat.color] ?? COLOR_STYLES.indigo).dot
              }`}
            />
            {cat.label}
          </button>
        ))}
        {canManageCategories && (
          <button
            type="button"
            onClick={() => setCategoriesModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold border border-dashed border-slate-300 text-slate-600 hover:border-indigo-400 hover:text-indigo-700 bg-white cursor-pointer"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Gerenciar categorias
          </button>
        )}
      </div>

      {/* Main Split: Calendar Grid (8 cols) + Selected Day / Month Agenda (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Monthly Calendar Grid */}
        <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-300/80 shadow-sm overflow-hidden">
          {/* Month Navigation Bar */}
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goPrevMonth}
                className="rounded-xl p-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Mês anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-950 min-w-[175px] text-center">
                {MONTH_NAMES[viewMonth]} de {viewYear}
              </h2>
              <button
                type="button"
                onClick={goNextMonth}
                className="rounded-xl p-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Próximo mês"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-lg px-2.5 py-1">
                {monthEvents.length}{" "}
                {monthEvents.length === 1 ? "evento no mês" : "eventos no mês"}
              </span>
              <button
                type="button"
                onClick={goToday}
                className="rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                Hoje
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-2.5 text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-600"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Carregando calendário...
            </div>
          ) : (
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
              {calendarCells.map((cell) => {
                const dayEvents = eventsByDate.get(cell.iso) ?? [];
                const isToday = cell.iso === todayIso;
                const isSelected = cell.iso === selectedDate;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      if (!cell.inCurrentMonth) {
                        const [y, m] = cell.iso.split("-").map(Number);
                        if (y && m) {
                          setViewYear(y);
                          setViewMonth(m - 1);
                        }
                      }
                      setSelectedDate((prev) =>
                        prev === cell.iso ? null : cell.iso
                      );
                    }}
                    className={`min-h-[58px] sm:min-h-[104px] p-1 sm:p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                      !cell.inCurrentMonth
                        ? "bg-slate-50/70 text-slate-400"
                        : "bg-white text-slate-900 hover:bg-indigo-50/40"
                    } ${
                      isSelected
                        ? "ring-2 ring-inset ring-indigo-600 bg-indigo-50/60"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold ${
                          isToday
                            ? "bg-indigo-600 text-white shadow-xs"
                            : isSelected
                            ? "bg-indigo-100 text-indigo-800"
                            : ""
                        }`}
                      >
                        {cell.day}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="flex gap-0.5 sm:hidden">
                          {dayEvents.slice(0, 3).map((ev) => (
                            <span
                              key={ev.id}
                              className={`h-1.5 w-1.5 rounded-full ${
                                getCategoryMeta(ev.tipo).dot
                              }`}
                            />
                          ))}
                        </span>
                      )}
                    </div>

                    {/* Desktop event pills inside day cell */}
                    <div className="hidden sm:flex flex-col gap-1 mt-1 w-full">
                      {dayEvents.slice(0, 2).map((ev) => {
                        const meta = getCategoryMeta(ev.tipo);
                        return (
                          <span
                            key={ev.id}
                            className={`block truncate rounded-md px-1.5 py-0.5 text-[10px] font-bold border ${meta.pill}`}
                            title={ev.titulo}
                          >
                            {ev.titulo}
                          </span>
                        );
                      })}
                      {dayEvents.length > 2 && (
                        <span className="text-[10px] font-bold text-indigo-700 pl-1">
                          +{dayEvents.length - 2} mais
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Legend */}
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-semibold text-slate-600">
            {categories.map((cat) => (
              <span key={cat.key} className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    (COLOR_STYLES[cat.color] ?? COLOR_STYLES.indigo).dot
                  }`}
                />
                {cat.label}
              </span>
            ))}
          </div>
        </div>

        {/* Right Side Panel: Selected Day OR Month/Upcoming Agenda */}
        <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-300/80 shadow-sm p-5 space-y-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-extrabold text-slate-950">
                {selectedDate
                  ? `Dia ${formatDateBR(selectedDate)}`
                  : monthEvents.length > 0
                  ? `Agenda de ${MONTH_NAMES[viewMonth]}`
                  : "Próximos Eventos"}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedDate
                  ? `${sidePanelEvents.length} ${
                      sidePanelEvents.length === 1 ? "evento" : "eventos"
                    } nesta data`
                  : monthEvents.length > 0
                  ? "Clique em um dia no calendário para filtrar"
                  : `Sem eventos em ${MONTH_NAMES[viewMonth]} — mostrando próximos`}
              </p>
            </div>

            {selectedDate && (
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer shrink-0"
              >
                Ver mês
              </button>
            )}
          </div>

          {selectedDate && canCreate && (
            <button
              type="button"
              onClick={() => openNewEventModal(selectedDate)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 px-3 py-2 text-xs font-bold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Adicionar evento em {formatDateBR(selectedDate)}</span>
            </button>
          )}

          {sidePanelEvents.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Nenhum compromisso registrado para esta data.
            </div>
          ) : (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {sidePanelEvents.map((ev) => {
                const meta = getCategoryMeta(ev.tipo);
                return (
                  <div
                    key={ev.id}
                    onClick={() => jumpToEvent(ev)}
                    className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 hover:border-indigo-300 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[11px] font-bold text-slate-600">
                          {formatDateBR(ev.data)}
                        </span>
                      </div>

                      {canDelete && !ev.id.startsWith("holiday-br-") && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(ev);
                          }}
                          disabled={saving}
                          title="Excluir evento"
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <p className="text-sm font-extrabold text-slate-950 leading-snug">
                      {ev.titulo}
                    </p>

                    {ev.detalhe && (
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {ev.detalhe}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500 pt-1">
                      {ev.horario && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {ev.horario}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        {ev.publico}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create Event Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">
                  Novo Evento no Calendário
                </h2>
                <p className="text-xs text-slate-600">
                  Sincronizado automaticamente com os demais perfis da escola.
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
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Título do evento *
                </label>
                <input
                  type="text"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex: Prova Bimestral de Matemática, Festa Junina..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Horário
                  </label>
                  <input
                    type="text"
                    value={horario}
                    onChange={(e) => setHorario(e.target.value)}
                    placeholder="Ex: 08h30 às 11h30"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Categoria
                    </label>
                    {canManageCategories && (
                      <button
                        type="button"
                        onClick={() => setCategoriesModalOpen(true)}
                        className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                      >
                        + Gerenciar
                      </button>
                    )}
                  </div>
                  <select
                    value={tipo}
                    onChange={(e) =>
                      setTipo(e.target.value as CalendarEventCategory)
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 bg-white"
                  >
                    {categories.map((cat) => (
                      <option key={cat.key} value={cat.key}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Público (Grupo / Segmento)
                  </label>
                  <select
                    value={publicoGroup}
                    onChange={(e) => {
                      setPublicoGroup(e.target.value as PublicoGroupKey);
                      setSelectedClassroomIds([]);
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 bg-white"
                  >
                    {PUBLICO_GROUPS.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {activePublicoGroupMeta.supportsClassrooms && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      Turmas de {activePublicoGroupMeta.label} (opcional)
                    </span>
                    {selectedClassroomIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedClassroomIds([])}
                        className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                      >
                        Limpar seleção ({selectedClassroomIds.length})
                      </button>
                    )}
                  </div>

                  {filteredClassroomsForGroup.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      Nenhuma turma cadastrada neste segmento — o evento irá
                      para <strong>{activePublicoGroupMeta.label}</strong>.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
                        {filteredClassroomsForGroup.map((cls) => {
                          const checked = selectedClassroomIds.includes(cls.id);
                          return (
                            <button
                              key={cls.id}
                              type="button"
                              onClick={() => toggleClassroomSelection(cls.id)}
                              className={`rounded-lg px-2.5 py-1 text-xs font-bold border transition-colors cursor-pointer ${
                                checked
                                  ? "bg-indigo-600 text-white border-indigo-600"
                                  : "bg-white text-slate-700 border-slate-300 hover:border-indigo-400"
                              }`}
                            >
                              {cls.nome}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {selectedClassroomIds.length === 0
                          ? `Nenhuma turma selecionada: o evento vai para todas as turmas de ${activePublicoGroupMeta.label}.`
                          : `${selectedClassroomIds.length} ${
                              selectedClassroomIds.length === 1
                                ? "turma selecionada"
                                : "turmas selecionadas"
                            }.`}
                      </p>
                    </>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Detalhes / Orientações
                </label>
                <textarea
                  rows={3}
                  value={detalhe}
                  onChange={(e) => setDetalhe(e.target.value)}
                  placeholder="Informações úteis para famílias e professores..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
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
                  className="rounded-xl px-5 py-2 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Salvando..." : "Adicionar ao Calendário"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Categories Modal */}
      {categoriesModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-extrabold text-slate-950">
                  Categorias do Calendário
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCategoriesModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <form onSubmit={handleAddCategory} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nova categoria
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCatLabel}
                      onChange={(e) => setNewCatLabel(e.target.value)}
                      placeholder="Ex: Esportes, Conselho de Classe..."
                      maxLength={48}
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                    <button
                      type="submit"
                      disabled={savingCategories || !newCatLabel.trim()}
                      className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Cor da etiqueta
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(
                      Object.keys(COLOR_STYLES) as CalendarCategoryColor[]
                    ).map((colorKey) => (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => setNewCatColor(colorKey)}
                        title={COLOR_STYLES[colorKey].name}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                          newCatColor === colorKey
                            ? "border-slate-900 ring-2 ring-slate-900/20 bg-slate-50 text-slate-900"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${COLOR_STYLES[colorKey].dot}`}
                        />
                        {COLOR_STYLES[colorKey].name}
                      </button>
                    ))}
                  </div>
                </div>
              </form>

              <div className="border-t border-slate-200 pt-3 space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  Categorias existentes ({categories.length})
                </p>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {categories.map((cat) => {
                    const style =
                      COLOR_STYLES[cat.color] ?? COLOR_STYLES.indigo;
                    return (
                      <div
                        key={cat.key}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-2.5 w-2.5 rounded-full shrink-0 ${style.dot}`}
                          />
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {cat.label}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={savingCategories || categories.length <= 1}
                          onClick={() => handleDeleteCategory(cat)}
                          title={
                            categories.length <= 1
                              ? "Mantenha pelo menos uma categoria"
                              : `Excluir ${cat.label}`
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
