"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileSignature,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { NAV_BY_ROLE, ROLES } from "@/data/mockSchool";
import { isNavModuleEnabled, isRoleEnabled, PLAN_PRESETS } from "@/lib/modules";
import { StaffPermission } from "@/lib/permissions";
import { useRole } from "@/context/RoleContext";
import { FirstAccessPasswordScreen } from "@/components/auth/FirstAccessPasswordScreen";
import { ChangePasswordModal } from "@/components/auth/ChangePasswordModal";
import { UserRole } from "@/types/school";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Wallet,
  MessageCircle,
  GraduationCap,
  Users,
  Megaphone,
  CalendarDays,
  BarChart3,
  ClipboardCheck,
  FileSpreadsheet,
  BellRing,
  QrCode,
  BookOpen,
  FileSignature,
  UserCog,
};

const ROLE_BUTTONS: {
  id: UserRole;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  activeClasses: string;
}[] = [
  {
    id: "direcao",
    label: "Direção",
    icon: Building2,
    activeClasses: "bg-indigo-600 text-white shadow-sm",
  },
  {
    id: "professor",
    label: "Professor",
    icon: UserCheck,
    activeClasses: "bg-emerald-600 text-white shadow-sm",
  },
  {
    id: "responsavel",
    label: "Responsável",
    icon: GraduationCap,
    activeClasses: "bg-amber-600 text-white shadow-sm",
  },
];

const ROLE_AVATAR_STYLES: Record<UserRole, string> = {
  direcao: "bg-indigo-600 text-white ring-indigo-200",
  professor: "bg-emerald-600 text-white ring-emerald-200",
  responsavel: "bg-amber-600 text-white ring-amber-200",
};

const ROLE_NAV_ACTIVE_STYLES: Record<UserRole, string> = {
  direcao: "bg-indigo-600 text-white font-semibold shadow-sm",
  professor: "bg-emerald-600 text-white font-semibold shadow-sm",
  responsavel: "bg-amber-600 text-white font-semibold shadow-sm",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    authLoading,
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
    selectSchool,
  } = useRole();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [bellRead, setBellRead] = useState(false);

  const isAdmin = user?.role === "admin";
  const isSchoolSuperuser =
    isAdmin || (user?.role === "direcao" && Boolean(user.isSchoolAdmin));
  const displayUserName = user?.nome || currentRoleMetaOrFallback(role).userName;
  const displayUserSubtitle =
    user?.cargo || user?.email || currentRoleMetaOrFallback(role).userTitle;
  const displayInitials = displayUserName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const brandColor = activeSchool.primaryColor || "#4f46e5";

  const currentRoleMeta = ROLES[role];
  const navItems = NAV_BY_ROLE[role].filter((item) => {
    if (item.id === "usuarios") {
      return isSchoolSuperuser;
    }
    if (!isNavModuleEnabled(item.id, activeSchool.enabledModules)) {
      return false;
    }
    if (user && user.role === "direcao" && !user.isSchoolAdmin) {
      return user.permissions.includes(item.id as StaffPermission);
    }
    return true;
  });
  const currentPresetName =
    PLAN_PRESETS.find((p) => p.id === activeSchool.planPreset)?.name ??
    "Personalizado";

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-white text-slate-900 border-r border-slate-300/80 shadow-xs">
      {/* Brand Header + Quick School Switcher */}
      <div className="px-4 py-4 border-b border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm shrink-0 overflow-hidden"
              style={{ backgroundColor: brandColor }}
            >
              {activeSchool.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeSchool.logoUrl}
                  alt={activeSchool.nome}
                  className="h-full w-full object-cover bg-white"
                />
              ) : (
                <GraduationCap className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-slate-950 truncate">
                {activeSchool.nome}
              </p>
              <p
                className="text-[11px] font-semibold truncate"
                style={{ color: brandColor }}
              >
                {lockedByDomain && activeDomain
                  ? activeDomain
                  : currentPresetName}
              </p>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-950"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* School Switcher (only for authenticated Admin operator) */}
        {isAdmin && !lockedByDomain && schools.length > 1 && (
          <select
            value={activeSchool.id}
            onChange={(e) => selectSchool(e.target.value)}
            aria-label="Trocar escola ativa"
            className="w-full rounded-lg bg-slate-100 border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
          >
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome} ({s.enabledModules.length} mód.)
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Active Role Summary Pill */}
      <div className="px-4 pt-3 pb-1.5">
        <div className="rounded-xl bg-slate-100 border border-slate-300/70 px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
            Perfil ativo
          </p>
          <p className="text-xs font-bold text-slate-950 mt-0.5">
            {currentRoleMeta.label}
            {user?.role === "direcao" && (
              <span
                className={`ml-1.5 inline-block rounded-full px-1.5 py-0.5 text-[9px] font-bold align-middle ${
                  user.isSchoolAdmin
                    ? "bg-indigo-100 text-indigo-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {user.isSchoolAdmin ? "Superusuário" : "Autonomia Limitada"}
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-1.5 space-y-0.5">
        {navItems.map((item) => {
          const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveModule(item.id);
                setMobileMenuOpen(false);
              }}
              style={
                isActive && role === "direcao"
                  ? { backgroundColor: brandColor }
                  : undefined
              }
              className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13px] transition-colors text-left cursor-pointer ${
                isActive
                  ? ROLE_NAV_ACTIVE_STYLES[role]
                  : "text-slate-700 hover:bg-slate-100 hover:text-slate-950 font-semibold"
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {item.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isActive
                        ? "bg-white/25 text-white"
                        : "bg-slate-200 text-slate-800"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                {item.status === "em_breve" && !item.badge && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-slate-400"
                    title="Módulo planejado — clique para ver prévia"
                  />
                )}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Footer: Demo Operator Link + Compliance Info */}
      <div className="p-3 border-t border-slate-200 space-y-2">
        <div className="rounded-xl bg-slate-100 px-3 py-2 border border-slate-300/70">
          <div className="flex items-center gap-2 text-[11px] font-bold text-slate-900">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            <span>LGPD & Lei 9.870/99</span>
          </div>
          <p className="text-[10px] font-medium text-slate-600 mt-0.5 leading-snug">
            Dados restritos à escola.
          </p>
        </div>

        {isAdmin && !lockedByDomain && (
          <Link
            href="/admin"
            className="w-full flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-colors"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-700" />
            <span>Console Técnico (/admin)</span>
          </Link>
        )}

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setChangePasswordOpen(true);
          }}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-colors cursor-pointer"
        >
          <KeyRound className="h-3.5 w-3.5 text-indigo-700" />
          <span>Alterar minha senha</span>
        </button>

        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sair da conta</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex bg-[#eef2f6] text-slate-900">
      {authLoading ? (
        <div className="flex-1 flex items-center justify-center p-8 text-sm font-semibold text-slate-600">
          Verificando sessão autenticada...
        </div>
      ) : user?.mustChangePassword ? (
        <FirstAccessPasswordScreen />
      ) : (
        <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-68 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-300/80 shadow-2xs print:hidden">
          <div className="flex items-center justify-between gap-2 px-3 sm:px-6 py-2.5 sm:py-3">
            {/* Left: Mobile Menu + School Term */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden rounded-lg p-2 text-slate-700 hover:bg-slate-100"
                aria-label="Abrir menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="hidden sm:block">
                <p className="text-xs font-bold text-slate-900">
                  Ano Letivo {activeSchool.anoLetivo} • {activeSchool.bimestreAtual}
                </p>
                <p className="text-[11px] font-medium text-slate-600">{activeSchool.cidade}</p>
              </div>
            </div>

            {/* Center: Quick Profile Switcher (only for Admin preview) or Active Role Badge */}
            {isAdmin ? (
              <div className="flex items-center gap-0.5 sm:gap-1 rounded-xl bg-slate-200/80 p-1 border border-slate-300/80 overflow-x-auto max-w-full">
                <span className="hidden xl:inline-block px-2 text-[11px] font-bold text-slate-700">
                  Ver como:
                </span>
                {ROLE_BUTTONS.map((btn) => {
                  const Icon = btn.icon;
                  const active = role === btn.id && activeModule !== "planos";
                  const enabled = isRoleEnabled(btn.id, activeSchool.enabledModules);
                  return (
                    <button
                      key={btn.id}
                      onClick={() => setRole(btn.id)}
                      title={
                        enabled
                          ? `Visualizar como ${btn.label}`
                          : `Módulo desativado no plano atual de ${activeSchool.nome}`
                      }
                      className={`flex items-center gap-1 sm:gap-1.5 rounded-lg px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap ${
                        !enabled
                          ? "text-slate-400 line-through cursor-not-allowed opacity-70"
                          : active
                          ? `${btn.activeClasses} cursor-pointer`
                          : "text-slate-700 hover:text-slate-950 hover:bg-white/80 cursor-pointer"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{btn.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 border border-slate-300/80 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold text-slate-800 min-w-0 max-w-[165px] sm:max-w-none">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">
                  {user?.role === "direcao" && !user.isSchoolAdmin
                    ? user.cargo || "Secretaria"
                    : user?.role === "direcao" && user.isSchoolAdmin
                    ? "Direção Geral"
                    : currentRoleMeta.label}
                </span>
              </div>
            )}

            {/* Right: Quick Users Button (Superuser), Notifications & Active Persona */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {isSchoolSuperuser && role === "direcao" && (
                <button
                  type="button"
                  onClick={() => setActiveModule("usuarios")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    activeModule === "usuarios"
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200"
                  }`}
                >
                  <UserCog className="h-3.5 w-3.5 shrink-0" />
                  <span>Usuários</span>
                </button>
              )}
              <button
                onClick={() => {
                  setBellRead(true);
                  const target =
                    role === "professor"
                      ? "ocorrencias"
                      : isNavModuleEnabled("comunicados", activeSchool.enabledModules)
                      ? "comunicados"
                      : "dashboard";
                  setActiveModule(target);
                }}
                className="relative rounded-xl p-2 text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer"
                aria-label="Notificações"
                title="Abrir comunicados e avisos"
              >
                <Bell className="h-5 w-5" />
                {!bellRead && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-600 ring-2 ring-white" />
                )}
              </button>
              <div className="hidden sm:flex items-center gap-2.5 pl-2.5 border-l border-slate-300">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold ring-2 ${ROLE_AVATAR_STYLES[role]}`}
                >
                  {displayInitials || currentRoleMeta.avatarInitials}
                </div>
                <div className="hidden md:block leading-tight">
                  <p className="text-xs font-bold text-slate-900">
                    {displayUserName}
                  </p>
                  <p className="text-[11px] font-medium text-slate-600">
                    {displayUserSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChangePasswordOpen(true)}
                title="Alterar minha senha"
                aria-label="Alterar minha senha"
                className="rounded-xl p-2 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
              >
                <KeyRound className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={logout}
                title="Sair da conta"
                aria-label="Sair da conta"
                className="rounded-xl p-2 text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
              >
                <LogOut className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-3 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-7xl w-full mx-auto min-w-0 overflow-x-hidden">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (only on small phone screens < 768px) */}
      {navItems.length > 0 && (
        <nav
          aria-label="Navegação rápida mobile"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-300/90 shadow-lg px-1.5 py-1.5 print:hidden"
        >
          <div
            className="grid gap-1 max-w-lg mx-auto"
            style={{
              gridTemplateColumns: `repeat(${Math.min(5, navItems.length)}, minmax(0, 1fr))`,
            }}
          >
            {navItems.slice(0, 5).map((item) => {
              const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
              const isActive = activeModule === item.id;
              const activeTextColor =
                role === "responsavel"
                  ? "text-amber-700 bg-amber-50"
                  : role === "professor"
                  ? "text-emerald-700 bg-emerald-50"
                  : "text-indigo-700 bg-indigo-50";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveModule(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 px-1 transition-colors cursor-pointer ${
                    isActive
                      ? `${activeTextColor} font-extrabold`
                      : "text-slate-600 hover:text-slate-900 font-semibold"
                  }`}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span className="text-[10px] leading-tight truncate max-w-full">
                    {item.label.split(" ")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-5 right-3 left-3 sm:left-auto sm:right-5 z-50 sm:max-w-sm rounded-2xl bg-slate-900 text-white px-4 py-3 shadow-xl border border-slate-700/80 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-semibold text-white">{toast.title}</p>
            {toast.description && (
              <p className="text-slate-300 mt-0.5 leading-relaxed">
                {toast.description}
              </p>
            )}
          </div>
        </div>
      )}
        </>
      )}
      {changePasswordOpen && user && (
        <ChangePasswordModal
          userName={user.nome}
          onClose={() => setChangePasswordOpen(false)}
          onSuccess={() =>
            showToast(
              "Senha atualizada",
              "Sua senha pessoal foi alterada com sucesso."
            )
          }
        />
      )}
    </div>
  );
}

function currentRoleMetaOrFallback(role: UserRole) {
  return ROLES[role];
}
