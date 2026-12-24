"use client";

import { Check } from "lucide-react";
import { categoryIcon } from "@/components/campaigns/category-icon";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/primitives";
import { BR_STATES, cn } from "@/lib/utils";
import type { FieldErrors, FundraiserForm } from "@/validation/fundraiser";

export interface Cause {
  id: string;
  slug: string;
  name: string;
  icon: string | null;
}

export interface StepProps {
  form: FundraiserForm;
  errors: FieldErrors;
  onChange: (patch: Partial<FundraiserForm>) => void;
}

const GOALS = [1_000, 3_000, 5_000, 10_000];
const reais = (n: number) => n.toLocaleString("pt-BR");

export function BasicsStep({ form, errors, onChange, causes }: StepProps & { causes: Cause[] }) {
  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="text-sm font-semibold text-trust">Qual é a causa?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {causes.map((c) => {
            const Icon = categoryIcon(c.icon);
            return (
              <label key={c.id} className="cursor-pointer">
                <input type="radio" name="cause" value={c.id} checked={form.categoryId === c.id} onChange={() => onChange({ categoryId: c.id })} className="peer sr-only" />
                <span className="flex h-full min-h-14 items-center gap-2 rounded-xl border border-line bg-white px-2 py-2.5 text-[0.8125rem] sm:gap-2.5 sm:px-3 sm:text-sm font-semibold leading-tight text-trust transition-colors hover:border-hope/40 hover:bg-hope-50 peer-checked:border-hope peer-checked:bg-hope-50 peer-checked:text-hope-700 peer-checked:ring-1 peer-checked:ring-hope peer-focus-visible:ring-2 peer-focus-visible:ring-hope">
                  <Icon className="size-5 shrink-0 text-hope" aria-hidden /> <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{c.name}</span>
                </span>
              </label>
            );
          })}
        </div>
        {errors.categoryId && <p className="mt-1.5 text-xs font-medium text-danger" role="alert">{errors.categoryId}</p>}
      </fieldset>

      <Field id="title" label="Título da arrecadação" hint="Diga quem precisa e do quê. Ex.: Cirurgia da cadela Mel" error={errors.title}>
        <Input id="title" value={form.title} maxLength={140} onChange={(e) => onChange({ title: e.target.value })} aria-invalid={Boolean(errors.title)} aria-describedby={describedBy("title", errors.title, true)} />
      </Field>

      <div>
        <Field id="goal" label="Quanto você precisa?" error={errors.goalReais}>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center font-semibold text-muted" aria-hidden>R$</span>
            <Input
              id="goal"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              className="h-14 pl-11 text-xl font-bold sm:text-xl"
              value={form.goalReais === null ? "" : reais(form.goalReais)}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                onChange({ goalReais: digits ? Number(digits) : null });
              }}
              aria-invalid={Boolean(errors.goalReais)}
              aria-describedby={describedBy("goal", errors.goalReais)}
            />
          </div>
        </Field>
        <div className="mt-2 flex flex-wrap gap-2">
          {GOALS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => onChange({ goalReais: g })}
              aria-pressed={form.goalReais === g}
              className={cn(
                "min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors",
                form.goalReais === g ? "border-hope bg-hope-50 text-hope-700" : "border-line bg-white text-trust hover:border-hope/40",
              )}
            >
              R$ {reais(g)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
        <Field id="city" label="Cidade" error={errors.city}>
          <Input id="city" autoComplete="address-level2" value={form.city} maxLength={120} onChange={(e) => onChange({ city: e.target.value })} aria-invalid={Boolean(errors.city)} aria-describedby={describedBy("city", errors.city)} />
        </Field>
        <Field id="state" label="Estado" error={errors.state}>
          <Select id="state" autoComplete="address-level1" value={form.state} onChange={(e) => onChange({ state: e.target.value })} aria-invalid={Boolean(errors.state)} aria-describedby={describedBy("state", errors.state)}>
            <option value="">UF</option>
            {BR_STATES.map((uf) => <option key={uf}>{uf}</option>)}
          </Select>
        </Field>
      </div>
    </div>
  );
}

export function StoryStep({ form, errors, onChange, cause }: StepProps & { cause?: Cause }) {
  const missing = 50 - form.story.trim().length;
  return (
    <div className="space-y-6">
      <div>
      <Field id="story" label="Conte o que aconteceu" error={errors.story}>
        <Textarea
          id="story"
          rows={9}
          maxLength={20000}
          placeholder="Do seu jeito, como contaria a um amigo. Se já tiver um texto pronto, pode colar aqui."
          value={form.story}
          onChange={(e) => onChange({ story: e.target.value })}
          aria-invalid={Boolean(errors.story)}
          aria-describedby={errors.story ? "story-error" : "story-count"}
        />
      </Field>
      <p id="story-count" className={cn("mt-1.5 flex items-center gap-1.5 text-xs", missing > 0 ? "text-muted" : "font-semibold text-hope-700")}>
        {missing > 0 ? `Faltam ${missing} letras para o mínimo` : <><Check className="size-3.5" aria-hidden /> Bom tamanho. Quanto mais detalhes, mais confiança.</>}
      </p>
      </div>

      <Field id="objective" label="Para que o dinheiro vai servir?" hint="Ex.: cirurgia, remédios e consultas de retorno" error={errors.objective}>
        <Input id="objective" value={form.objective} maxLength={300} onChange={(e) => onChange({ objective: e.target.value })} aria-invalid={Boolean(errors.objective)} aria-describedby={describedBy("objective", errors.objective, true)} />
      </Field>

      {cause?.slug === "criancas" && (
        <Notice tone="info" title="Protegendo a criança">Não escreva o nome completo, a escola ou o endereço dela. É preciso ter autorização do responsável legal.</Notice>
      )}
      {cause?.slug === "saude" && (
        <Notice tone="info" title="Sobre a doença">Conte só o necessário. Laudos e exames vão em particular para a nossa equipe, no passo “Seus dados”.</Notice>
      )}
    </div>
  );
}
