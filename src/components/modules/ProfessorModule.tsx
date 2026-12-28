"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  Save,
  TrendingUp,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { StudentReportCardModal } from "@/components/modules/StudentReportCardModal";
import {
  AttendanceRecordDto,
  AttendanceStatus,
  BimestreOption,
  BIMESTRES,
  calculateGradeAverage,
  clampGrade,
  ClassroomRecord,
  GradeRecordDto,
  normalizeBimestre,
  StudentAttendanceStats,
  StudentRecord,
  TeacherRecord,
} from "@/lib/academic";

interface TeacherSlot {
  key: string;
  classroom: ClassroomRecord;
  disciplina: string;
  role: "regente" | "disciplina";
}

interface AttendanceDraft {
  status: AttendanceStatus;
  observacao: string;
}

interface GradeDraft {
  nota1: string;
  nota2: string;
  recuperacao: string;
  observacao: string;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getLatestWeekdayIso(): string {
  const d = new Date();
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() - 1);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatGradeInput(value: number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

export function ProfessorModule() {
  const { user, activeSchool, activeModule, setActiveModule, showToast } = useRole();
  const isRealTeacher = user?.role === "professor";

  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loadingBase, setLoadingBase] = useState<boolean>(true);

  const [selectedTeacherId, setSelectedTeacherId] = useState<string>("");
  const [selectedSlotKey, setSelectedSlotKey] = useState<string>("");

  // Dashboard summaries
  const [overallFreqPct, setOverallFreqPct] = useState<number | null>(null);
  const [overallAvgGrade, setOverallAvgGrade] = useState<number | null>(null);
  const [reportCardStudentId, setReportCardStudentId] = useState<string | null>(null);

  // Attendance state
  const [attendanceDate, setAttendanceDate] = useState<string>(getLatestWeekdayIso);
  const [attendanceDrafts, setAttendanceDrafts] = useState<
    Record<string, AttendanceDraft>
  >({});
  const [attendanceStats, setAttendanceStats] = useState<
    Record<string, StudentAttendanceStats>
  >({});
  const [loadingAttendance, setLoadingAttendance] = useState<boolean>(false);
  const [savingAttendance, setSavingAttendance] = useState<boolean>(false);

  // Grades state
  const [selectedBimestre, setSelectedBimestre] = useState<BimestreOption>(
    normalizeBimestre(activeSchool.bimestreAtual)
  );
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, GradeDraft>>({});
  const [loadingGrades, setLoadingGrades] = useState<boolean>(false);
  const [savingGrades, setSavingGrades] = useState<boolean>(false);

  // Load base school data (teachers, classrooms, students + summaries)
  const loadBaseData = useCallback(async () => {
    if (!activeSchool.id || activeSchool.id === "fallback") return;
    setLoadingBase(true);
    try {
      const bimestre = normalizeBimestre(activeSchool.bimestreAtual);
      const [tRes, cRes, sRes, attSumRes, grdSumRes] = await Promise.allSettled([
        fetch(`/api/schools/${activeSchool.id}/teachers`, { cache: "no-store" }),
        fetch(`/api/schools/${activeSchool.id}/classrooms`, { cache: "no-store" }),
        fetch(`/api/schools/${activeSchool.id}/students`, { cache: "no-store" }),
        fetch(`/api/schools/${activeSchool.id}/attendance`, { cache: "no-store" }),
        fetch(
          `/api/schools/${activeSchool.id}/grades?bimestre=${encodeURIComponent(bimestre)}`,
          { cache: "no-store" }
        ),
      ]);

      let loadedTeachers: TeacherRecord[] = [];
      if (tRes.status === "fulfilled" && tRes.value.ok) {
        const d = await tRes.value.json();
        loadedTeachers = d.teachers ?? [];
        setTeachers(loadedTeachers);
      }
      if (cRes.status === "fulfilled" && cRes.value.ok) {
        const d = await cRes.value.json();
        setClassrooms(d.classrooms ?? []);
      }
      if (sRes.status === "fulfilled" && sRes.value.ok) {
        const d = await sRes.value.json();
        setStudents(d.students ?? []);
      }
      if (attSumRes.status === "fulfilled" && attSumRes.value.ok) {
        const d = await attSumRes.value.json();
        setOverallFreqPct(
          typeof d.summary?.overallFrequencyPct === "number"
            ? d.summary.overallFrequencyPct
            : null
        );
      }
      if (grdSumRes.status === "fulfilled" && grdSumRes.value.ok) {
        const d = await grdSumRes.value.json();
        setOverallAvgGrade(d.summary?.overallAverage ?? null);
      }

      // Pick teacher: if logged in as a real professor, match by email/name first
      setSelectedTeacherId((prev) => {
        if (user?.role === "professor") {
          const byEmail = loadedTeachers.find(
            (t) =>
              t.email &&
              t.email.trim().toLowerCase() === user.email.trim().toLowerCase()
          );
          if (byEmail) return byEmail.id;
          const byName = loadedTeachers.find(
            (t) => t.nome.trim().toLowerCase() === user.nome.trim().toLowerCase()
          );
          if (byName) return byName.id;
        }
        if (prev && loadedTeachers.some((t) => t.id === prev)) return prev;
        const firstAllocated = loadedTeachers.find(
          (t) => t.assignedClassrooms.length > 0 && t.status === "ativo"
        );
        return firstAllocated?.id ?? loadedTeachers[0]?.id ?? "";
      });
    } catch (err) {
      console.error("Failed to load professor workspace:", err);
      showToast("Erro ao carregar", "Não foi possível carregar os dados do professor.");
    } finally {
      setLoadingBase(false);
    }
  }, [activeSchool.id, activeSchool.bimestreAtual, showToast, user?.email, user?.nome, user?.role]);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  const allocatedTeachers = useMemo(
    () =>
      teachers.filter(
        (t) => t.status !== "inativo" && t.assignedClassrooms.length > 0
      ),
    [teachers]
  );

  const currentTeacher = useMemo(
    () =>
      teachers.find((t) => t.id === selectedTeacherId) ??
      allocatedTeachers[0] ??
      null,
    [teachers, allocatedTeachers, selectedTeacherId]
  );

  // Build list of (classroom + disciplina) slots taught by the selected teacher
  const teacherSlots: TeacherSlot[] = useMemo(() => {
    if (!currentTeacher) return [];
    const targetName = currentTeacher.nome.trim().toLowerCase();
    const slots: TeacherSlot[] = [];

    for (const c of classrooms) {
      if (
        c.teachingModel === "polivalente" &&
        c.regentTeacherName &&
        c.regentTeacherName.trim().toLowerCase() === targetName
      ) {
        slots.push({
          key: `${c.id}::Geral`,
          classroom: c,
          disciplina: "Geral",
          role: "regente",
        });
      }
      if (c.teachingModel === "disciplinas") {
        for (const s of c.subjectAssignments) {
          if (s.professor.trim().toLowerCase() === targetName) {
            slots.push({
              key: `${c.id}::${s.disciplina}`,
              classroom: c,
              disciplina: s.disciplina,
              role: "disciplina",
            });
          }
        }
      }
    }

    return slots;
  }, [currentTeacher, classrooms]);

  // Keep selectedSlotKey valid whenever teacherSlots change
  useEffect(() => {
    if (teacherSlots.length === 0) {
      setSelectedSlotKey("");
      return;
    }
    if (!teacherSlots.some((s) => s.key === selectedSlotKey)) {
      setSelectedSlotKey(teacherSlots[0].key);
    }
  }, [teacherSlots, selectedSlotKey]);

  const activeSlot = useMemo(
    () => teacherSlots.find((s) => s.key === selectedSlotKey) ?? teacherSlots[0] ?? null,
    [teacherSlots, selectedSlotKey]
  );

  const slotStudents = useMemo(() => {
    if (!activeSlot) return [];
    return students
      .filter(
        (s) => s.classroomId === activeSlot.classroom.id && s.status === "ativo"
      )
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [activeSlot, students]);

  // Unique active students taught by this teacher across all their classrooms
  const uniqueStudentsCount = useMemo(() => {
    const classroomIds = new Set(teacherSlots.map((s) => s.classroom.id));
    return students.filter(
      (s) => s.status === "ativo" && s.classroomId && classroomIds.has(s.classroomId)
    ).length;
  }, [teacherSlots, students]);

  // Load attendance for activeSlot + attendanceDate
  const loadAttendance = useCallback(async () => {
    if (!activeSchool.id || !activeSlot || activeModule !== "chamada") return;
    setLoadingAttendance(true);
    try {
      const params = new URLSearchParams({
        classroomId: activeSlot.classroom.id,
        date: attendanceDate,
        disciplina: activeSlot.disciplina,
      });
      const res = await fetch(
        `/api/schools/${activeSchool.id}/attendance?${params.toString()}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      const records: AttendanceRecordDto[] = data.records ?? [];
      const stats: StudentAttendanceStats[] = data.studentStats ?? [];

      const recordByStudent = new Map(records.map((r) => [r.studentId, r]));
      const nextDrafts: Record<string, AttendanceDraft> = {};
      for (const s of slotStudents) {
        const rec = recordByStudent.get(s.id);
        nextDrafts[s.id] = {
          status: rec?.status ?? "presente",
          observacao: rec?.observacao ?? "",
        };
      }
      setAttendanceDrafts(nextDrafts);

      const nextStats: Record<string, StudentAttendanceStats> = {};
      for (const st of stats) {
        nextStats[st.studentId] = st;
      }
      setAttendanceStats(nextStats);
    } finally {
      setLoadingAttendance(false);
    }
  }, [activeSchool.id, activeSlot, attendanceDate, activeModule, slotStudents]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  // Load grades for activeSlot + selectedBimestre
  const loadGrades = useCallback(async () => {
    if (!activeSchool.id || !activeSlot || activeModule !== "notas") return;
    setLoadingGrades(true);
    try {
      const params = new URLSearchParams({
        classroomId: activeSlot.classroom.id,
        bimestre: selectedBimestre,
        disciplina: activeSlot.disciplina,
      });
      const res = await fetch(
        `/api/schools/${activeSchool.id}/grades?${params.toString()}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      const records: GradeRecordDto[] = data.records ?? [];
      const recByStudent = new Map(records.map((r) => [r.studentId, r]));

      const nextDrafts: Record<string, GradeDraft> = {};
      for (const s of slotStudents) {
        const rec = recByStudent.get(s.id);
        nextDrafts[s.id] = {
          nota1: formatGradeInput(rec?.nota1),
          nota2: formatGradeInput(rec?.nota2),
          recuperacao: formatGradeInput(rec?.recuperacao),
          observacao: rec?.observacao ?? "",
        };
      }
      setGradeDrafts(nextDrafts);
    } finally {
      setLoadingGrades(false);
    }
  }, [activeSchool.id, activeSlot, selectedBimestre, activeModule, slotStudents]);

  useEffect(() => {
    loadGrades();
  }, [loadGrades]);

  // Attendance actions
  const setStudentAttendance = (
    studentId: string,
    status: AttendanceStatus
  ) => {
    setAttendanceDrafts((prev) => ({
      ...prev,
      [studentId]: {
        status,
        observacao: prev[studentId]?.observacao ?? "",
      },
    }));
  };

  const setStudentAttendanceNote = (studentId: string, observacao: string) => {
    setAttendanceDrafts((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status ?? "presente",
        observacao,
      },
    }));
  };

  const markAllPresent = () => {
    setAttendanceDrafts((prev) => {
      const next = { ...prev };
      for (const s of slotStudents) {
        next[s.id] = {
          status: "presente",
          observacao: prev[s.id]?.observacao ?? "",
        };
      }
      return next;
    });
  };

  const saveAttendance = async () => {
    if (!activeSlot || slotStudents.length === 0) return;
    setSavingAttendance(true);
    try {
      const entries = slotStudents.map((s) => ({
        studentId: s.id,
        status: attendanceDrafts[s.id]?.status ?? "presente",
        observacao: attendanceDrafts[s.id]?.observacao ?? "",
      }));

      const res = await fetch(`/api/schools/${activeSchool.id}/attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classroomId: activeSlot.classroom.id,
          date: attendanceDate,
          disciplina: activeSlot.disciplina,
          entries,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("Erro ao salvar chamada", data.error ?? "Tente novamente.");
        return;
      }

      const nextStats: Record<string, StudentAttendanceStats> = {};
      for (const st of data.studentStats ?? []) {
        nextStats[st.studentId] = st;
      }
      setAttendanceStats(nextStats);

      // Refresh summary KPIs so "Minhas Turmas" updates immediately without F5
      fetch(`/api/schools/${activeSchool.id}/attendance`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.summary) {
            setOverallFreqPct(
              typeof d.summary.overallFrequencyPct === "number"
                ? d.summary.overallFrequencyPct
                : null
            );
          }
        })
        .catch(() => {});

      showToast(
        "Chamada registrada",
        `Frequência de ${activeSlot.classroom.nome} (${attendanceDate}) salva com sucesso.`
      );
    } finally {
      setSavingAttendance(false);
    }
  };

  // Grades actions
  const updateGradeField = (
    studentId: string,
    field: keyof GradeDraft,
    value: string
  ) => {
    setGradeDrafts((prev) => ({
      ...prev,
      [studentId]: {
        nota1: prev[studentId]?.nota1 ?? "",
        nota2: prev[studentId]?.nota2 ?? "",
        recuperacao: prev[studentId]?.recuperacao ?? "",
        observacao: prev[studentId]?.observacao ?? "",
        [field]: value,
      },
    }));
  };

  const isInvalidGradeInput = (raw: string | undefined): boolean => {
    if (!raw || raw.trim() === "") return false;
    const num = Number(raw.trim().replace(",", "."));
    return !Number.isFinite(num) || num < 0 || num > 10;
  };

  const saveGrades = async () => {
    if (!activeSlot || slotStudents.length === 0) return;

    // Validate all inputs strictly (0 to 10) before calling API
    for (const s of slotStudents) {
      const d = gradeDrafts[s.id];
      if (!d) continue;
      const checks: Array<{ label: string; val: string }> = [
        { label: "Av. 1", val: d.nota1 },
        { label: "Av. 2", val: d.nota2 },
        { label: "Recuperação", val: d.recuperacao },
      ];
      for (const c of checks) {
        if (isInvalidGradeInput(c.val)) {
          showToast(
            `Nota inválida (${c.label})`,
            `${s.nome}: "${c.val}" não é válido. Informe uma nota numérica entre 0 e 10.`
          );
          return;
        }
      }
    }

    setSavingGrades(true);
    try {
      const entries = slotStudents.map((s) => {
        const d = gradeDrafts[s.id];
        return {
          studentId: s.id,
          nota1:
            !d?.nota1 || d.nota1.trim() === ""
              ? null
              : Number(d.nota1.trim().replace(",", ".")),
          nota2:
            !d?.nota2 || d.nota2.trim() === ""
              ? null
              : Number(d.nota2.trim().replace(",", ".")),
          recuperacao:
            !d?.recuperacao || d.recuperacao.trim() === ""
              ? null
              : Number(d.recuperacao.trim().replace(",", ".")),
          observacao: d?.observacao ?? "",
        };
      });

      const res = await fetch(`/api/schools/${activeSchool.id}/grades`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classroomId: activeSlot.classroom.id,
          bimestre: selectedBimestre,
          disciplina: activeSlot.disciplina,
          entries,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("Erro ao salvar notas", data.error ?? "Tente novamente.");
        return;
      }

      // Refresh summary average so "Minhas Turmas" updates immediately without F5
      const activeBim = normalizeBimestre(activeSchool.bimestreAtual);
      fetch(
        `/api/schools/${activeSchool.id}/grades?bimestre=${encodeURIComponent(activeBim)}`,
        { cache: "no-store" }
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.summary !== undefined) {
            setOverallAvgGrade(d.summary.overallAverage ?? null);
          }
        })
        .catch(() => {});

      showToast(
        "Notas salvas",
        `Boletim de ${activeSlot.classroom.nome} • ${activeSlot.disciplina} (${selectedBimestre}) atualizado.`
      );
    } finally {
      setSavingGrades(false);
    }
  };

  // Computed Attendance Day Summary
  const daySummary = useMemo(() => {
    let presente = 0;
    let falta = 0;
    let justificada = 0;
    for (const s of slotStudents) {
      const st = attendanceDrafts[s.id]?.status ?? "presente";
      if (st === "presente") presente += 1;
      else if (st === "falta") falta += 1;
      else justificada += 1;
    }
    const total = slotStudents.length;
    const pct =
      total > 0 ? Math.round(((presente + justificada) / total) * 1000) / 10 : 100;
    return { presente, falta, justificada, total, pct };
  }, [slotStudents, attendanceDrafts]);

  // Computed Grades Summary
  const gradesSummary = useMemo(() => {
    const medias: number[] = [];
    let aprovados = 0;
    let atencao = 0;
    for (const s of slotStudents) {
      const d = gradeDrafts[s.id];
      const avg = calculateGradeAverage(
        clampGrade(d?.nota1),
        clampGrade(d?.nota2),
        clampGrade(d?.recuperacao)
      );
      if (avg !== null) {
        medias.push(avg);
        if (avg >= 6) aprovados += 1;
        else atencao += 1;
      }
    }
    const classAvg =
      medias.length > 0
        ? Math.round((medias.reduce((a, b) => a + b, 0) / medias.length) * 10) / 10
        : null;
    return {
      classAvg,
      aprovados,
      atencao,
      lancados: medias.length,
      total: slotStudents.length,
    };
  }, [slotStudents, gradeDrafts]);

  const jumpToSlot = (slotKey: string, target: "chamada" | "notas") => {
    setSelectedSlotKey(slotKey);
    setActiveModule(target);
  };

  // Shared Teacher Persona Bar
  const renderTeacherSelectorBar = () => (
    <div className="rounded-2xl bg-emerald-950 text-white p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shrink-0 shadow-xs">
          <UserCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            {isRealTeacher ? "Portal do Professor" : "Visualização Docente"} • {activeSchool.nome}
          </p>
          <p className="text-sm font-extrabold truncate">
            {currentTeacher?.nome ?? user?.nome ?? "Selecione um professor"}
          </p>
        </div>
      </div>

      {!isRealTeacher && allocatedTeachers.length > 1 && (
        <div className="flex items-center gap-2">
          <label
            htmlFor="teacher-persona-select"
            className="text-xs font-semibold text-emerald-200 shrink-0"
          >
            Trocar docente:
          </label>
          <select
            id="teacher-persona-select"
            value={currentTeacher?.id ?? ""}
            onChange={(e) => setSelectedTeacherId(e.target.value)}
            className="rounded-xl bg-emerald-900 border border-emerald-700 px-3 py-2 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-400 cursor-pointer max-w-[260px]"
          >
            {allocatedTeachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome} ({t.assignedClassrooms.length} aloc.)
              </option>
            ))}
          </select>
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
              className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {renderTeacherSelectorBar()}

      {/* VIEW 1: MINHAS TURMAS (DASHBOARD) */}
      {activeModule === "dashboard" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
                Minhas Turmas
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Acesso rápido à chamada diária e ao lançamento de notas do{" "}
                <strong>{activeSchool.bimestreAtual}</strong>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveModule("chamada")}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 shadow-sm cursor-pointer"
              >
                <ClipboardCheck className="h-4 w-4" />
                <span>Abrir Chamada</span>
              </button>
              <button
                onClick={() => setActiveModule("notas")}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-800 border border-slate-300 hover:bg-slate-50 shadow-2xs cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <span>Lançar Notas</span>
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Turmas Atribuídas
                </p>
                <GraduationCap className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-extrabold text-slate-950 mt-2">
                {new Set(teacherSlots.map((s) => s.classroom.id)).size}
              </p>
              <p className="text-[11px] font-semibold text-slate-600 mt-1">
                {teacherSlots.length}{" "}
                {teacherSlots.length === 1 ? "disciplina/alocação" : "disciplinas/alocações"}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Alunos Atendidos
                </p>
                <Users className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="text-2xl font-extrabold text-slate-950 mt-2">
                {uniqueStudentsCount}
              </p>
              <p className="text-[11px] font-semibold text-slate-600 mt-1">
                Matrículas ativas nas suas turmas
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
                {overallFreqPct !== null
                  ? `${overallFreqPct.toFixed(1).replace(".", ",")}%`
                  : "—"}
              </p>
              <p className="text-[11px] font-semibold text-slate-600 mt-1">
                {overallFreqPct !== null
                  ? "Calculada a partir das chamadas salvas"
                  : "Sem chamadas registradas ainda"}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Média ({activeSchool.bimestreAtual})
                </p>
                <TrendingUp className="h-4 w-4 text-amber-600" />
              </div>
              <p className="text-2xl font-extrabold text-slate-950 mt-2">
                {overallAvgGrade !== null
                  ? overallAvgGrade.toFixed(1).replace(".", ",")
                  : "—"}
              </p>
              <p className="text-[11px] font-semibold text-slate-600 mt-1">
                Nota média das avaliações lançadas
              </p>
            </div>
          </div>

          {/* Assigned Classrooms Cards */}
          {teacherSlots.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-300/80 p-8 text-center">
              <BookOpen className="h-9 w-9 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-900 mt-2">
                Este professor ainda não possui turmas vinculadas
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Selecione outro docente no seletor acima ou vincule turmas no painel da Direção.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {teacherSlots.map((slot) => (
                <div
                  key={slot.key}
                  className="rounded-2xl bg-white border border-slate-300/80 p-5 shadow-2xs flex flex-col justify-between gap-4 hover:border-emerald-400 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                            slot.role === "regente"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-indigo-50 text-indigo-700 border-indigo-200"
                          }`}
                        >
                          {slot.role === "regente"
                            ? "Regente Polivalente"
                            : slot.disciplina}
                        </span>
                        <h3 className="text-lg font-extrabold text-slate-950 mt-2">
                          {slot.classroom.nome}
                        </h3>
                        <p className="text-xs font-semibold text-slate-600">
                          {slot.classroom.serie} • Turno {slot.classroom.turno}
                        </p>
                      </div>
                      <span className="rounded-xl bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-extrabold text-slate-800">
                        {slot.classroom.activeStudentsCount} alunos
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100">
                    <button
                      onClick={() => jumpToSlot(slot.key, "chamada")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      <span>Fazer Chamada</span>
                    </button>
                    <button
                      onClick={() => jumpToSlot(slot.key, "notas")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      <span>Lançar Notas</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: CHAMADA / FREQUÊNCIA */}
      {activeModule === "chamada" && (
        <div className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
                Chamada & Frequência
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Marque presenças, faltas e justificativas em 1 toque. O percentual de frequência é recalculado automaticamente.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={markAllPresent}
                disabled={slotStudents.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="h-4 w-4 text-emerald-600" />
                <span>Todos presentes</span>
              </button>
              <button
                onClick={saveAttendance}
                disabled={savingAttendance || slotStudents.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{savingAttendance ? "Salvando..." : "Salvar Chamada"}</span>
              </button>
            </div>
          </div>

          {/* Controls Bar */}
          <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs flex flex-col md:flex-row md:items-center gap-4">
            <div className="flex-1">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Turma / Disciplina
              </label>
              <select
                value={activeSlot?.key ?? ""}
                onChange={(e) => setSelectedSlotKey(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {teacherSlots.map((slot) => (
                  <option key={slot.key} value={slot.key}>
                    {slot.classroom.nome} •{" "}
                    {slot.role === "regente" ? "Regente (Geral)" : slot.disciplina} (
                    {slot.classroom.turno})
                  </option>
                ))}
              </select>
            </div>

            <div className="w-full md:w-52">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Data da Aula
              </label>
              <div className="relative">
                <Calendar className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={attendanceDate}
                  max={getTodayIso()}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* Day Summary Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-emerald-700">
                Presentes
              </p>
              <p className="text-xl font-extrabold text-emerald-900 mt-0.5">
                {daySummary.presente}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-rose-700">
                Faltas
              </p>
              <p className="text-xl font-extrabold text-rose-900 mt-0.5">
                {daySummary.falta}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-amber-800">
                Justificadas
              </p>
              <p className="text-xl font-extrabold text-amber-950 mt-0.5">
                {daySummary.justificada}
              </p>
            </div>
            <div className="rounded-xl bg-white border border-slate-300/80 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Presença do Dia
              </p>
              <p className="text-xl font-extrabold text-slate-950 mt-0.5">
                {daySummary.pct.toFixed(1).replace(".", ",")}%
              </p>
            </div>
          </div>

          {/* Student Attendance List */}
          <div className="rounded-2xl bg-white border border-slate-300/80 shadow-2xs overflow-hidden">
            {loadingAttendance ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Carregando lista de chamada...
              </div>
            ) : slotStudents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Nenhum aluno ativo encontrado nesta turma.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {slotStudents.map((student) => {
                  const draft = attendanceDrafts[student.id] ?? {
                    status: "presente" as AttendanceStatus,
                    observacao: "",
                  };
                  const stats = attendanceStats[student.id];
                  const freqPct = stats?.frequencyPct ?? 100;

                  return (
                    <div
                      key={student.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-extrabold text-slate-950">
                            {student.nome}
                          </p>
                          <span className="text-[11px] font-mono font-semibold text-slate-500">
                            {student.matricula}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold border ${
                              freqPct >= 85
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : freqPct >= 75
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-rose-50 text-rose-700 border-rose-200"
                            }`}
                          >
                            Freq. {freqPct.toFixed(0)}%
                            {stats ? ` (${stats.absentCount} faltas)` : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[11px] font-mono text-slate-500">
                            Matrícula {student.matricula}
                          </span>
                          <button
                            type="button"
                            onClick={() => setReportCardStudentId(student.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2 py-0.5 text-[11px] font-bold text-indigo-700 cursor-pointer"
                          >
                            <BookOpen className="h-3 w-3" />
                            <span>Ver Boletim</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto">
                        <div className="grid grid-cols-3 sm:inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() =>
                              setStudentAttendance(student.id, "presente")
                            }
                            className={`inline-flex items-center justify-center gap-1 rounded-lg px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                              draft.status === "presente"
                                ? "bg-emerald-600 text-white shadow-xs"
                                : "text-slate-700 hover:bg-white"
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Presente</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setStudentAttendance(student.id, "falta")}
                            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                              draft.status === "falta"
                                ? "bg-rose-600 text-white shadow-xs"
                                : "text-slate-700 hover:bg-white"
                            }`}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Falta</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStudentAttendance(student.id, "justificada")
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                              draft.status === "justificada"
                                ? "bg-amber-500 text-white shadow-xs"
                                : "text-slate-700 hover:bg-white"
                            }`}
                          >
                            <AlertCircle className="h-3.5 w-3.5" />
                            <span>Justif.</span>
                          </button>
                        </div>

                        <input
                          type="text"
                          value={draft.observacao}
                          onChange={(e) =>
                            setStudentAttendanceNote(student.id, e.target.value)
                          }
                          placeholder="Obs. (opcional)"
                          className="w-full sm:w-44 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: NOTAS POR BIMESTRE */}
      {activeModule === "notas" && (
        <div className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
                Notas por Bimestre
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Lance as avaliações (0 a 10). A média bimestral e a situação do aluno são calculadas em tempo real.
              </p>
            </div>
            <button
              onClick={saveGrades}
              disabled={savingGrades || slotStudents.length === 0}
              className="inline-flex items-center gap-2 self-start rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{savingGrades ? "Salvando..." : "Salvar Notas"}</span>
            </button>
          </div>

          {/* Controls Bar */}
          <div className="rounded-2xl bg-white border border-slate-300/80 p-4 shadow-2xs flex flex-col md:flex-row md:items-center gap-4">
            <div className="flex-1">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Turma / Disciplina
              </label>
              <select
                value={activeSlot?.key ?? ""}
                onChange={(e) => setSelectedSlotKey(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {teacherSlots.map((slot) => (
                  <option key={slot.key} value={slot.key}>
                    {slot.classroom.nome} •{" "}
                    {slot.role === "regente" ? "Regente (Geral)" : slot.disciplina} (
                    {slot.classroom.turno})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Bimestre
              </label>
              <div className="flex flex-wrap gap-1.5">
                {BIMESTRES.map((bim) => (
                  <button
                    key={bim}
                    type="button"
                    onClick={() => setSelectedBimestre(bim)}
                    className={`rounded-xl px-3 py-2 text-xs font-bold border transition-colors cursor-pointer ${
                      selectedBimestre === bim
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {bim}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Grades Summary Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-white border border-slate-300/80 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Média da Turma
              </p>
              <p className="text-xl font-extrabold text-slate-950 mt-0.5">
                {gradesSummary.classAvg !== null
                  ? gradesSummary.classAvg.toFixed(1).replace(".", ",")
                  : "—"}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-emerald-700">
                Na Média (≥ 6,0)
              </p>
              <p className="text-xl font-extrabold text-emerald-900 mt-0.5">
                {gradesSummary.aprovados}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-rose-700">
                Atenção (&lt; 6,0)
              </p>
              <p className="text-xl font-extrabold text-rose-900 mt-0.5">
                {gradesSummary.atencao}
              </p>
            </div>
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-indigo-700">
                Avaliados
              </p>
              <p className="text-xl font-extrabold text-indigo-950 mt-0.5">
                {gradesSummary.lancados}/{gradesSummary.total}
              </p>
            </div>
          </div>

          {/* Grades Spreadsheet Table */}
          <div className="rounded-2xl bg-white border border-slate-300/80 shadow-2xs overflow-x-auto">
            {loadingGrades ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Carregando planilha de notas...
              </div>
            ) : slotStudents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Nenhum aluno ativo encontrado nesta turma.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-4">Aluno</th>
                    <th className="py-3 px-3 w-28 text-center">Av. 1 (Prova)</th>
                    <th className="py-3 px-3 w-28 text-center">Av. 2 (Trab.)</th>
                    <th className="py-3 px-3 w-28 text-center">Recuperação</th>
                    <th className="py-3 px-3 w-24 text-center">Média</th>
                    <th className="py-3 px-4 w-32 text-center">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {slotStudents.map((student) => {
                    const d = gradeDrafts[student.id] ?? {
                      nota1: "",
                      nota2: "",
                      recuperacao: "",
                      observacao: "",
                    };
                    const avg = calculateGradeAverage(
                      clampGrade(d.nota1),
                      clampGrade(d.nota2),
                      clampGrade(d.recuperacao)
                    );

                    return (
                      <tr
                        key={student.id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <p className="text-sm font-extrabold text-slate-950">
                            {student.nome}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500">
                            {student.matricula}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="10"
                            value={d.nota1}
                            onChange={(e) =>
                              updateGradeField(student.id, "nota1", e.target.value)
                            }
                            placeholder="—"
                            className="w-20 text-center rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                        </td>
                        <td className="py-3 px-3 text-center">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="10"
                            value={d.nota2}
                            onChange={(e) =>
                              updateGradeField(student.id, "nota2", e.target.value)
                            }
                            placeholder="—"
                            className="w-20 text-center rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                        </td>
                        <td className="py-3 px-3 text-center">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="10"
                            value={d.recuperacao}
                            onChange={(e) =>
                              updateGradeField(
                                student.id,
                                "recuperacao",
                                e.target.value
                              )
                            }
                            placeholder="—"
                            className="w-20 text-center rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                          />
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`text-base font-extrabold ${
                              avg === null
                                ? "text-slate-400"
                                : avg >= 6
                                ? "text-emerald-700"
                                : "text-rose-700"
                            }`}
                          >
                            {avg !== null ? avg.toFixed(1).replace(".", ",") : "—"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {avg === null ? (
                            <span className="inline-block rounded-full bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold">
                              Pendente
                            </span>
                          ) : avg >= 6 ? (
                            <span className="inline-block rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold">
                              Na média
                            </span>
                          ) : (
                            <span className="inline-block rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold">
                              Atenção
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
      {reportCardStudentId && (
        <StudentReportCardModal
          schoolId={activeSchool.id}
          schoolName={activeSchool.nome}
          anoLetivo={activeSchool.anoLetivo}
          studentId={reportCardStudentId}
          onClose={() => setReportCardStudentId(null)}
        />
      )}
    </div>
  );
}
