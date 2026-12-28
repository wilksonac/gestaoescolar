"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Check,
  Database,
  ExternalLink,
  Globe,
  Lock,
  Palette,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  FEATURE_CATALOG,
  FeatureKey,
  getSuggestedMonthlyRange,
  LimitPolicy,
  PLAN_PRESETS,
  STUDENT_TIERS,
} from "@/lib/modules";
import { useRole } from "@/context/RoleContext";

const CATEGORY_STYLES: Record<string, string> = {
  Base: "bg-slate-200 text-slate-800",
  Pedagógico: "bg-indigo-100 text-indigo-800",
  Financeiro: "bg-emerald-100 text-emerald-800",
  Comunicação: "bg-amber-100 text-amber-800",
};

export function PlanConfigPanel() {
  const {
    schools,
    activeSchool,
    savingSchool,
    selectSchool,
    updateSchoolModules,
    updateSchoolConfig,
    createSchool,
    deleteSchool,
  } = useRole();

  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newPresetId, setNewPresetId] = useState<string>("pedagogico");
  const [newStudentLimit, setNewStudentLimit] = useState<number>(300);
  const [customLimitInput, setCustomLimitInput] = useState<string>(
    String(activeSchool.studentLimit)
  );
  const [domainInput, setDomainInput] = useState<string>(
    activeSchool.customDomain ?? ""
  );
  const [logoInput, setLogoInput] = useState<string>(activeSchool.logoUrl ?? "");
  const [colorInput, setColorInput] = useState<string>(
    activeSchool.primaryColor || "#4f46e5"
  );

  useEffect(() => {
    setCustomLimitInput(String(activeSchool.studentLimit));
    setDomainInput(activeSchool.customDomain ?? "");
    setLogoInput(activeSchool.logoUrl ?? "");
    setColorInput(activeSchool.primaryColor || "#4f46e5");
  }, [
    activeSchool.id,
    activeSchool.studentLimit,
    activeSchool.customDomain,
    activeSchool.logoUrl,
    activeSchool.primaryColor,
  ]);

  const usagePercent = Math.min(
    100,
    Math.round(
      (activeSchool.activeStudentsCount / Math.max(1, activeSchool.studentLimit)) *
        100
    )
  );
  const isNearLimit = usagePercent >= 85;
  const isOverLimit = activeSchool.activeStudentsCount > activeSchool.studentLimit;

  const priceEstimate = getSuggestedMonthlyRange(
    activeSchool.enabledModules,
    activeSchool.studentLimit
  );

  const handleToggleFeature = async (key: FeatureKey) => {
    if (key === "academico") return;
    const exists = activeSchool.enabledModules.includes(key);
    const nextModules = exists
      ? activeSchool.enabledModules.filter((m) => m !== key)
      : [...activeSchool.enabledModules, key];
    await updateSchoolModules(activeSchool.id, nextModules);
  };

  const handleApplyPreset = async (presetId: string, modules: FeatureKey[]) => {
    await updateSchoolModules(activeSchool.id, modules, presetId);
  };

  const handleSelectTier = async (limit: number, suggestedWhatsapp: number) => {
    const hasWhatsapp = activeSchool.enabledModules.includes("whatsapp");
    await updateSchoolConfig(activeSchool.id, {
      studentLimit: limit,
      whatsappQuota: hasWhatsapp ? suggestedWhatsapp : activeSchool.whatsappQuota,
    });
  };

  const handleSaveCustomLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(customLimitInput, 10);
    if (Number.isNaN(parsed) || parsed < 10) return;
    await updateSchoolConfig(activeSchool.id, { studentLimit: parsed });
  };

  const handleChangePolicy = async (policy: LimitPolicy) => {
    await updateSchoolConfig(activeSchool.id, { limitPolicy: policy });
  };

  const handleSaveWhiteLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSchoolConfig(activeSchool.id, {
      customDomain: domainInput.trim() || null,
      logoUrl: logoInput.trim() || null,
      primaryColor: colorInput,
    });
  };

  const handleCreateSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const preset =
      PLAN_PRESETS.find((p) => p.id === newPresetId) ?? PLAN_PRESETS[0];
    await createSchool({
      nome: newName.trim(),
      cidade: newCity.trim() || "Unidade Principal",
      planPreset: preset.id,
      enabledModules: preset.modules,
      studentLimit: newStudentLimit,
      limitPolicy: "alert",
    });
    setNewName("");
    setNewCity("");
    setShowNewForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white">
            <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-300" />
            <span>Acesso Exclusivo do Operador Técnico • Banco PostgreSQL Ativo</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-2 tracking-tight">
            Perfis de Implementação, Porte & Módulos
          </h1>
          <p className="text-sm text-slate-700 mt-1 max-w-2xl">
            Combine o pacote de módulos com a faixa de alunos de cada escola. Tudo salvo no backend e completamente isolado dos dados pedagógicos e financeiros.
          </p>
        </div>

        {/* LGPD Technical Isolation Banner */}
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="text-xs text-emerald-950 leading-relaxed">
            <p className="font-extrabold">
              Privacidade por Arquitetura (LGPD — Controlador x Operador)
            </p>
            <p className="text-emerald-900 mt-0.5">
              Como gerenciador do sistema, você enxerga <strong>apenas dados técnicos e agregados</strong> (nome da escola, pacote, módulos habilitados e contador total de alunos para faturamento). Nenhum nome de aluno, nota, responsável ou mensalidade é exposto neste console.
            </p>
          </div>
        </div>
      </div>

      {/* Schools Selector & Creation */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-300/80 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-indigo-700" />
            <div>
              <h2 className="text-base font-bold text-slate-950">
                Escolas Cadastradas ({schools.length})
              </h2>
              <p className="text-xs font-medium text-slate-600">
                Selecione uma escola para editar porte e módulos ou cadastre uma nova
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowNewForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-800 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Escola</span>
          </button>
        </div>

        {showNewForm && (
          <form
            onSubmit={handleCreateSchool}
            className="mb-5 rounded-xl bg-slate-100 p-4 border border-slate-300/80 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Nome da escola
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: Colégio São Lucas"
                className="w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-950 border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Unidade / Descrição
              </label>
              <input
                type="text"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="Ex: Infantil e Fund. I"
                className="w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-950 border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Pacote de módulos
              </label>
              <select
                value={newPresetId}
                onChange={(e) => setNewPresetId(e.target.value)}
                className="w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-950 border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              >
                {PLAN_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Faixa de alunos
              </label>
              <select
                value={newStudentLimit}
                onChange={(e) => setNewStudentLimit(Number(e.target.value))}
                className="w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-950 border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              >
                {STUDENT_TIERS.map((tier) => (
                  <option key={tier.id} value={tier.limit}>
                    {tier.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingSchool}
                className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                Salvar
              </button>
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-slate-700 border border-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {schools.map((school) => {
            const isSelected = school.id === activeSchool.id;
            const presetName =
              PLAN_PRESETS.find((p) => p.id === school.planPreset)?.name ??
              "Personalizado";
            const pct = Math.min(
              100,
              Math.round(
                (school.activeStudentsCount / Math.max(1, school.studentLimit)) *
                  100
              )
            );
            return (
              <div
                key={school.id}
                onClick={() => selectSchool(school.id)}
                className={`rounded-xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? "border-indigo-600 bg-indigo-50/50 shadow-xs"
                    : "border-slate-200 bg-slate-50 hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-extrabold text-slate-950">
                      {school.nome}
                    </p>
                    {isSelected && (
                      <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white shrink-0">
                        Ativa
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-slate-600 mt-0.5">
                    {school.cidade}
                  </p>
                </div>

                {/* Aggregate student quota bar */}
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                    <span>
                      {school.activeStudentsCount} / {school.studentLimit} alunos
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full ${
                        pct >= 90 ? "bg-amber-500" : "bg-indigo-600"
                      }`}
                    />
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-200/80 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-indigo-800">
                      {presetName}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-600">
                      {school.enabledModules.length} módulos •{" "}
                      {school.limitPolicy === "block"
                        ? "Bloqueio rígido"
                        : "Alerta de faixa"}
                    </p>
                  </div>
                  {schools.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSchool(school.id);
                      }}
                      title="Remover escola"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-100 hover:text-rose-700 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 1: Student Tier & Quota Policy */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-300/80 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-indigo-700" />
            <div>
              <h2 className="text-base font-bold text-slate-950">
                1. Porte da Escola & Limite de Alunos — {activeSchool.nome}
              </h2>
              <p className="text-xs font-medium text-slate-600">
                Defina o teto de alunos do contrato e o comportamento quando a escola atingir o limite
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
            <Database className="h-3.5 w-3.5" />
            <span>{savingSchool ? "Salvando..." : "Persistido em PostgreSQL"}</span>
          </span>
        </div>

        {/* Technical Usage Meter + Suggested Price */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-5">
          <div className="lg:col-span-7 rounded-xl bg-slate-100 p-4 border border-slate-300/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Uso atual da cota (contador técnico agregado)
              </span>
              <span
                className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                  isOverLimit
                    ? "bg-rose-100 text-rose-800"
                    : isNearLimit
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {activeSchool.activeStudentsCount} / {activeSchool.studentLimit}{" "}
                alunos ({usagePercent}%)
              </span>
            </div>
            <div className="mt-2.5 h-3 w-full rounded-full bg-slate-300/80 overflow-hidden">
              <div
                style={{ width: `${usagePercent}%` }}
                className={`h-full rounded-full transition-all duration-300 ${
                  isOverLimit
                    ? "bg-rose-600"
                    : isNearLimit
                    ? "bg-amber-500"
                    : "bg-emerald-600"
                }`}
              />
            </div>
            {isNearLimit && (
              <p className="mt-2 text-[11px] font-bold text-amber-800 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Escola próxima ou acima do limite contratado — oportunidade de upgrade de faixa.
                </span>
              </p>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl bg-indigo-50 p-4 border border-indigo-200 flex flex-col justify-center">
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
              Referência comercial estimada
            </p>
            <p className="text-xl font-extrabold text-indigo-950 mt-1">
              R$ {priceEstimate.min.toLocaleString("pt-BR")} – R${" "}
              {priceEstimate.max.toLocaleString("pt-BR")}
              <span className="text-xs font-semibold text-indigo-700">/mês</span>
            </p>
            <p className="text-[11px] font-medium text-indigo-800 mt-0.5">
              Base: {priceEstimate.perStudentLabel} × {activeSchool.studentLimit} alunos ({activeSchool.enabledModules.length} módulos)
            </p>
          </div>
        </div>

        {/* Tier Preset Buttons + Custom Input */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          {STUDENT_TIERS.map((tier) => {
            const isCurrent = activeSchool.studentLimit === tier.limit;
            return (
              <button
                key={tier.id}
                disabled={savingSchool}
                onClick={() =>
                  handleSelectTier(tier.limit, tier.suggestedWhatsapp)
                }
                className={`text-left rounded-xl p-3.5 border-2 transition-all cursor-pointer ${
                  isCurrent
                    ? "border-indigo-600 bg-indigo-50/60 shadow-xs"
                    : "border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-950">
                    {tier.label}
                  </span>
                  {tier.recommended && (
                    <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                      Mais usado
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-medium text-slate-600 mt-1">
                  {tier.description}
                </p>
              </button>
            );
          })}

          {/* Custom Limit Form */}
          <form
            onSubmit={handleSaveCustomLimit}
            className="rounded-xl p-3.5 border-2 border-slate-200 bg-slate-50 flex flex-col justify-between"
          >
            <label className="text-xs font-extrabold text-slate-900">
              Limite sob medida
            </label>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="number"
                min={10}
                max={5000}
                value={customLimitInput}
                onChange={(e) => setCustomLimitInput(e.target.value)}
                className="w-full rounded-lg bg-white px-2.5 py-1.5 text-sm font-bold text-slate-950 border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <button
                type="submit"
                disabled={savingSchool}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                Aplicar
              </button>
            </div>
          </form>
        </div>

        {/* Limit Policy Selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            disabled={savingSchool}
            onClick={() => handleChangePolicy("alert")}
            className={`text-left rounded-xl p-3.5 border-2 transition-all cursor-pointer ${
              activeSchool.limitPolicy === "alert"
                ? "border-emerald-600 bg-emerald-50/60"
                : "border-slate-200 bg-slate-50 hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-950">
                Alerta de faixa (Recomendado)
              </span>
              {activeSchool.limitPolicy === "alert" && (
                <Check className="h-4 w-4 text-emerald-700" />
              )}
            </div>
            <p className="text-[11px] font-medium text-slate-700 mt-1">
              Não trava a secretaria na matrícula. Avisa a direção e sinaliza aqui no /admin para ajuste de faixa.
            </p>
          </button>

          <button
            type="button"
            disabled={savingSchool}
            onClick={() => handleChangePolicy("block")}
            className={`text-left rounded-xl p-3.5 border-2 transition-all cursor-pointer ${
              activeSchool.limitPolicy === "block"
                ? "border-rose-600 bg-rose-50/60"
                : "border-slate-200 bg-slate-50 hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-950">
                Bloqueio rígido no teto
              </span>
              {activeSchool.limitPolicy === "block" && (
                <Check className="h-4 w-4 text-rose-700" />
              )}
            </div>
            <p className="text-[11px] font-medium text-slate-700 mt-1">
              A API recusa novos cadastros de alunos quando atingir {activeSchool.studentLimit} alunos ativos.
            </p>
          </button>
        </div>
      </section>

      {/* Section 2: Presets */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-300/80 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-700" />
            <div>
              <h2 className="text-base font-bold text-slate-950">
                2. Pacotes Prontos de Módulos
              </h2>
              <p className="text-xs font-medium text-slate-600">
                Clique em um perfil de implementação para aplicar em 1 clique
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {PLAN_PRESETS.map((preset) => {
            const isCurrent = activeSchool.planPreset === preset.id;
            return (
              <button
                key={preset.id}
                disabled={savingSchool}
                onClick={() => handleApplyPreset(preset.id, preset.modules)}
                className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between ${
                  isCurrent
                    ? "border-indigo-600 bg-indigo-50/60 shadow-xs"
                    : "border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-white"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-slate-950">
                      {preset.name}
                    </span>
                    {isCurrent && (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white shrink-0">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-slate-600 mt-1 leading-relaxed">
                    {preset.tagline}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-700">
                    {preset.suggestedPrice}
                  </span>
                  <span className="text-[11px] font-bold text-slate-600">
                    {preset.modules.length} módulos
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 3: Individual Module Switches */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-300/80 shadow-sm">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-950">
            3. Ajuste Fino por Módulo (Autonomia Total)
          </h2>
          <p className="text-xs font-medium text-slate-600 mt-0.5">
            Ligue ou desligue qualquer atributo individualmente. O menu lateral, os perfis do topo e o Dashboard da Direção se adaptam na hora.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {FEATURE_CATALOG.map((feature) => {
            const enabled = activeSchool.enabledModules.includes(feature.key);
            return (
              <div
                key={feature.key}
                className={`rounded-xl p-4 border transition-colors flex items-start justify-between gap-4 ${
                  enabled
                    ? "border-slate-300 bg-white"
                    : "border-slate-200 bg-slate-100/70 opacity-85"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-950">
                      {feature.label}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        CATEGORY_STYLES[feature.category]
                      }`}
                    >
                      {feature.category}
                    </span>
                    {feature.required && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                        <Lock className="h-2.5 w-2.5" />
                        Obrigatório
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-slate-600 mt-1 leading-relaxed">
                    {feature.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  disabled={feature.required || savingSchool}
                  onClick={() => handleToggleFeature(feature.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none ${
                    feature.required
                      ? "bg-indigo-400 cursor-not-allowed"
                      : enabled
                      ? "bg-indigo-600 cursor-pointer"
                      : "bg-slate-300 cursor-pointer"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                      enabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 4: White-Label (Custom Domain, Logo & Brand Color) */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-300/80 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
              <Globe className="h-4.5 w-4.5 text-indigo-700" />
              <span>4. Domínio Próprio & Identidade Visual (White-Label)</span>
            </h2>
            <p className="text-xs font-medium text-slate-600 mt-0.5">
              Configure o domínio da própria escola (ex.:{" "}
              <code className="font-mono font-bold">portal.novohorizonte.com.br</code>),
              a cor principal e a logo. Quando acessada pelo domínio próprio, a escola fica isolada sem mostrar outras escolas nem o /admin.
            </p>
          </div>

          {activeSchool.customDomain && (
            <a
              href={`/?domain=${encodeURIComponent(activeSchool.customDomain)}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 px-3.5 py-2 text-xs font-bold transition-colors"
            >
              <span>Testar este domínio agora</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        <form onSubmit={handleSaveWhiteLabel} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Domínio próprio da escola (opcional)
              </label>
              <input
                type="text"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="Ex: portal.novohorizonte.com.br"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 leading-relaxed">
                <p className="font-bold text-slate-800">
                  Configuração DNS para a escola (produção):
                </p>
                <p className="mt-0.5 font-mono">
                  Tipo: CNAME • Nome: portal • Destino: cname.vercel-dns.com
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  URL da Logo da escola (opcional)
                </label>
                <div className="flex items-center gap-2.5">
                  <div
                    className="h-10 w-10 rounded-xl shrink-0 flex items-center justify-center text-white font-bold text-xs overflow-hidden border border-slate-200"
                    style={{ backgroundColor: colorInput }}
                  >
                    {logoInput.trim() ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={logoInput.trim()}
                        alt="Prévia logo"
                        className="h-full w-full object-cover bg-white"
                      />
                    ) : (
                      activeSchool.nome.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <input
                    type="url"
                    value={logoInput}
                    onChange={(e) => setLogoInput(e.target.value)}
                    placeholder="https://site-da-escola.com.br/logo.png"
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-slate-500" />
                  <span>Cor principal da escola</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { hex: "#4f46e5", label: "Índigo" },
                    { hex: "#059669", label: "Esmeralda" },
                    { hex: "#0284c7", label: "Azul" },
                    { hex: "#be123c", label: "Vinho" },
                    { hex: "#d97706", label: "Âmbar" },
                    { hex: "#1e293b", label: "Grafite" },
                  ].map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setColorInput(swatch.hex)}
                      title={swatch.label}
                      className={`h-8 w-8 rounded-lg border-2 transition-transform cursor-pointer ${
                        colorInput.toLowerCase() === swatch.hex
                          ? "border-slate-950 scale-110"
                          : "border-white shadow-xs"
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={colorInput}
                    onChange={(e) => setColorInput(e.target.value)}
                    aria-label="Escolher cor personalizada"
                    className="h-8 w-10 rounded-lg border border-slate-300 cursor-pointer bg-white p-0.5"
                  />
                  <span className="text-xs font-mono font-bold text-slate-600">
                    {colorInput}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-200">
            <button
              type="submit"
              disabled={savingSchool}
              className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              {savingSchool
                ? "Salvando..."
                : "Salvar Identidade & Domínio"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
