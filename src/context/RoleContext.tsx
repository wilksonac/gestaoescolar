"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ModuleId, UserRole } from "@/types/school";
import {
  ALL_FEATURE_KEYS,
  detectPlanPreset,
  FeatureKey,
  isNavModuleEnabled,
  isRoleEnabled,
  LimitPolicy,
  SchoolRecord,
} from "@/lib/modules";
import { StaffPermission } from "@/lib/permissions";

interface ToastMessage {
  id: number;
  title: string;
  description?: string;
}

interface CreateSchoolInput {
  nome: string;
  cidade: string;
  enabledModules: FeatureKey[];
  planPreset?: string;
  studentLimit?: number;
  limitPolicy?: LimitPolicy;
}

interface UpdateSchoolConfigInput {
  enabledModules?: FeatureKey[];
  planPreset?: string;
  studentLimit?: number;
  limitPolicy?: LimitPolicy;
  whatsappQuota?: number;
  customDomain?: string | null;
  logoUrl?: string | null;
  primaryColor?: string;
}

export interface ClientAuthUser {
  id: string;
  email: string;
  nome: string;
  cargo: string | null;
  role: "admin" | UserRole;
  isSchoolAdmin: boolean;
  mustChangePassword: boolean;
  permissions: StaffPermission[];
  schoolId: string | null;
  studentId: string | null;
}

interface RoleContextValue {
  user: ClientAuthUser | null;
  authLoading: boolean;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
  role: UserRole;
  setRole: (role: UserRole) => void;
  activeModule: ModuleId;
  setActiveModule: (moduleId: ModuleId) => void;
  toast: ToastMessage | null;
  showToast: (title: string, description?: string) => void;
  schools: SchoolRecord[];
  activeSchool: SchoolRecord;
  lockedByDomain: boolean;
  activeDomain: string | null;
  loadingSchools: boolean;
  savingSchool: boolean;
  selectSchool: (schoolId: string) => void;
  refreshSchools: () => Promise<void>;
  hasFeature: (feature: FeatureKey) => boolean;
  updateSchoolModules: (
    schoolId: string,
    enabledModules: FeatureKey[],
    planPreset?: string
  ) => Promise<void>;
  updateSchoolConfig: (
    schoolId: string,
    patch: UpdateSchoolConfigInput
  ) => Promise<void>;
  createSchool: (input: CreateSchoolInput) => Promise<void>;
  deleteSchool: (schoolId: string) => Promise<void>;
}

const FALLBACK_SCHOOL: SchoolRecord = {
  id: "fallback",
  slug: "colegio-horizonte",
  nome: "Colégio Horizonte",
  cidade: "Unidade Centro • Infantil e Fundamental",
  anoLetivo: "2026",
  bimestreAtual: "2º Bimestre",
  planPreset: "completo",
  enabledModules: [...ALL_FEATURE_KEYS],
  studentLimit: 300,
  activeStudentsCount: 284,
  limitPolicy: "alert",
  whatsappQuota: 1000,
  customDomain: null,
  logoUrl: null,
  primaryColor: "#4f46e5",
};

const RoleContext = createContext<RoleContextValue | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientAuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [role, setRoleState] = useState<UserRole>("direcao");
  const [activeModule, setActiveModuleState] = useState<ModuleId>(() => {
    if (typeof window !== "undefined") {
      const m = new URLSearchParams(window.location.search).get("modulo");
      if (m) return m as ModuleId;
    }
    return "dashboard";
  });

  const setActiveModule = useCallback((moduleId: ModuleId) => {
    setActiveModuleState(moduleId);
    if (typeof window !== "undefined" && window.location.pathname === "/") {
      const url = new URL(window.location.href);
      if (moduleId === "dashboard") {
        url.searchParams.delete("modulo");
      } else {
        url.searchParams.set("modulo", moduleId);
      }
      window.history.replaceState({}, "", url.toString());
    }
  }, []);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [schools, setSchools] = useState<SchoolRecord[]>([FALLBACK_SCHOOL]);
  const [activeSchoolId, setActiveSchoolId] = useState<string>(FALLBACK_SCHOOL.id);
  const [lockedByDomain, setLockedByDomain] = useState<boolean>(false);
  const [activeDomain, setActiveDomain] = useState<string | null>(null);
  const [loadingSchools, setLoadingSchools] = useState<boolean>(true);
  const [savingSchool, setSavingSchool] = useState<boolean>(false);

  const activeSchool =
    schools.find((s) => s.id === activeSchoolId) ?? schools[0] ?? FALLBACK_SCHOOL;

  const showToast = useCallback((title: string, description?: string) => {
    const id = Date.now();
    setToast({ id, title, description });
    setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 4000);
  }, []);

  const fetchSchools = useCallback(async () => {
    try {
      const res = await fetch("/api/schools", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.schools)) {
        setSchools(data.schools);
        if (data.schools.length === 0) {
          setActiveSchoolId("");
          return;
        }
        if (data.lockedByDomain && data.matchedSchoolId) {
          setLockedByDomain(true);
          setActiveDomain(data.activeDomain ?? null);
          setActiveSchoolId(data.matchedSchoolId);
          return;
        }
        setLockedByDomain(false);
        setActiveDomain(null);
        let savedId: string | null = null;
        try {
          savedId = window.localStorage.getItem("ge_active_school_id");
        } catch {
          // ignore storage errors
        }
        setActiveSchoolId((prev) => {
          if (prev !== "fallback" && data.schools.some((s: SchoolRecord) => s.id === prev)) {
            return prev;
          }
          if (savedId && data.schools.some((s: SchoolRecord) => s.id === savedId)) {
            return savedId;
          }
          return data.schools[0].id;
        });
      }
    } catch (err) {
      console.error("Failed to fetch schools:", err);
    } finally {
      setLoadingSchools(false);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setLoadingSchools(false);
        return;
      }
      const data = await res.json();
      const nextUser: ClientAuthUser | null = data.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        if (nextUser.role !== "admin") {
          setRoleState(nextUser.role);
        }
        await fetchSchools();
      } else {
        setLoadingSchools(false);
      }
    } catch (err) {
      console.error("Failed to check auth session:", err);
      setUser(null);
      setLoadingSchools(false);
    } finally {
      setAuthLoading(false);
    }
  }, [fetchSchools]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      setActiveModule("dashboard");
      if (typeof window !== "undefined") {
        window.location.href = "/login";
      }
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  // Keep active role and active module valid whenever school modules or user permissions change
  useEffect(() => {
    if (!isRoleEnabled(role, activeSchool.enabledModules)) {
      setRoleState("direcao");
    }
    if (
      activeModule === "usuarios" &&
      user &&
      user.role !== "admin" &&
      !(user.role === "direcao" && user.isSchoolAdmin)
    ) {
      setActiveModule(user.permissions[0] ?? "dashboard");
      return;
    }
    if (
      user &&
      user.role === "direcao" &&
      !user.isSchoolAdmin &&
      activeModule !== "planos" &&
      !user.permissions.includes(activeModule as StaffPermission)
    ) {
      setActiveModule(user.permissions[0] ?? "dashboard");
      return;
    }
    if (
      activeModule !== "planos" &&
      activeModule !== "usuarios" &&
      !isNavModuleEnabled(activeModule, activeSchool.enabledModules)
    ) {
      setActiveModule("dashboard");
    }
  }, [activeSchool, role, activeModule, user]);

  const setRole = (nextRole: UserRole) => {
    if (user && user.role !== "admin" && nextRole !== user.role) {
      showToast(
        "Perfil bloqueado pela sessão",
        "Para acessar outro perfil, saia e faça login com a conta correspondente."
      );
      return;
    }
    if (!isRoleEnabled(nextRole, activeSchool.enabledModules)) {
      showToast(
        "Perfil desativado neste plano",
        "Ative o módulo correspondente em Planos & Módulos para liberar este perfil."
      );
      return;
    }
    setRoleState(nextRole);
    setActiveModule("dashboard");
  };

  const selectSchool = (schoolId: string) => {
    setActiveSchoolId(schoolId);
    try {
      window.localStorage.setItem("ge_active_school_id", schoolId);
    } catch {
      // ignore storage errors
    }
    const found = schools.find((s) => s.id === schoolId);
    if (found) {
      showToast(
        `Escola ativa: ${found.nome}`,
        `${found.enabledModules.length} módulos habilitados neste perfil de implementação.`
      );
    }
  };

  const hasFeature = useCallback(
    (feature: FeatureKey) => activeSchool.enabledModules.includes(feature),
    [activeSchool.enabledModules]
  );

  const updateSchoolConfig = async (
    schoolId: string,
    patch: UpdateSchoolConfigInput
  ) => {
    setSavingSchool(true);
    try {
      const payload: Record<string, unknown> = { ...patch };
      if (patch.enabledModules) {
        const normalized = Array.from(
          new Set<FeatureKey>(["academico", ...patch.enabledModules])
        );
        payload.enabledModules = normalized;
        payload.planPreset = patch.planPreset ?? detectPlanPreset(normalized);
      }

      const res = await fetch(`/api/schools/${schoolId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast("Erro ao salvar configuração", err.error ?? "Tente novamente.");
        return;
      }
      const data = await res.json();
      setSchools((prev) =>
        prev.map((s) => (s.id === schoolId ? data.school : s))
      );
      showToast(
        "Configuração salva no banco",
        `${data.school.nome}: ${data.school.enabledModules.length} módulos • até ${data.school.studentLimit} alunos.`
      );
    } finally {
      setSavingSchool(false);
    }
  };

  const updateSchoolModules = async (
    schoolId: string,
    enabledModules: FeatureKey[],
    planPreset?: string
  ) => {
    await updateSchoolConfig(schoolId, { enabledModules, planPreset });
  };

  const createSchool = async (input: CreateSchoolInput) => {
    setSavingSchool(true);
    try {
      const res = await fetch("/api/schools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast("Erro ao criar escola", err.error ?? "Tente novamente.");
        return;
      }
      const data = await res.json();
      setSchools((prev) => [
        ...prev.filter((s) => s.id !== "fallback"),
        data.school,
      ]);
      setActiveSchoolId(data.school.id);
      showToast(
        `Escola "${data.school.nome}" criada`,
        "Salva no banco de dados com os módulos selecionados."
      );
    } finally {
      setSavingSchool(false);
    }
  };

  const deleteSchool = async (schoolId: string) => {
    setSavingSchool(true);
    try {
      const res = await fetch(`/api/schools/${schoolId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast("Não foi possível remover", err.error ?? "Tente novamente.");
        return;
      }
      setSchools((prev) => {
        const next = prev.filter((s) => s.id !== schoolId);
        if (activeSchoolId === schoolId && next[0]) {
          setActiveSchoolId(next[0].id);
        }
        return next;
      });
      showToast("Escola removida do banco");
    } finally {
      setSavingSchool(false);
    }
  };

  return (
    <RoleContext.Provider
      value={{
        user,
        authLoading,
        refreshAuth,
        logout,
        role,
        setRole,
        activeModule,
        setActiveModule,
        toast,
        showToast,
        schools,
        activeSchool,
        lockedByDomain,
        activeDomain,
        loadingSchools,
        savingSchool,
        selectSchool,
        refreshSchools: fetchSchools,
        hasFeature,
        updateSchoolModules,
        updateSchoolConfig,
        createSchool,
        deleteSchool,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error("useRole must be used inside RoleProvider");
  }
  return ctx;
}
