"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createFundraiserAction } from "@/app/(site)/criar-arrecadacao/actions";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/primitives";
import type { FundraiserOwner } from "@/server/repositories/fundraiser";
import { basicsSchema, fieldErrors, storySchema, type FieldErrors, type FundraiserForm } from "@/validation/fundraiser";
import { saveLocalDraft, useLocalDraft } from "./draft-store";
import { WizardShell } from "./shell";
import { BasicsStep, StoryStep, type Cause } from "./steps";

const RESUME = "/criar-arrecadacao?continuar=1";

/** Passos 1 e 2, sem exigir conta. O rascunho vai para o banco quando a pessoa entra. */
export function NewWizard({ causes, loggedIn, owner, resume }: { causes: Cause[]; loggedIn: boolean; owner?: string; resume: boolean }) {
  const router = useRouter();
  const form = useLocalDraft();
  const [step, setStep] = useState(resume ? 1 : 0);
  const [moved, setMoved] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [owners, setOwners] = useState<FundraiserOwner[] | null>(null);
  const [pending, startTransition] = useTransition();

  const go = (to: number) => {
    setMoved(true);
    setError(null);
    setNeedLogin(false);
    setStep(to);
  };
  const change = (patch: Partial<FundraiserForm>) => {
    saveLocalDraft({ ...form, ...patch });
    const left = Object.entries(errors).filter(([k]) => !(k in patch));
    setErrors(Object.fromEntries(left));
    if (left.length === 0) setError(null);
  };

  const create = (chosen?: string) => {
    if (!loggedIn) {
      setNeedLogin(true);
      return;
    }
    setError(null);
    startTransition(async () => {
      const r = await createFundraiserAction(form, chosen).catch(() => null);
      if (!r) setError("Sem conexão. Confira sua internet e tente de novo.");
      else if (r.ok) {
        router.push(`/criar-arrecadacao/${r.id}`);
        saveLocalDraft(null);
      } else if (r.needLogin) setNeedLogin(true);
      else if (r.owners) setOwners(r.owners);
      else {
        setError(r.error);
        if (r.errors) {
          setErrors(r.errors);
          if (Object.keys(fieldErrors(basicsSchema, form)).length > 0) setStep(0);
        }
      }
    });
  };

  const next = () => {
    const found = fieldErrors(step === 0 ? basicsSchema : storySchema, form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setError("Falta pouco: confira os campos destacados.");
      return;
    }
    if (step === 0) return go(1);
    const basics = fieldErrors(basicsSchema, form);
    if (Object.keys(basics).length > 0) {
      go(0);
      setErrors(basics);
      return;
    }
    create(owner);
  };

  const cause = causes.find((c) => c.id === form.categoryId);
  return (
    <WizardShell
      step={step}
      maxStep={1}
      onStep={go}
      moved={moved}
      form={form}
      cause={cause}
      error={error}
      pending={pending}
      onBack={step === 1 ? () => go(0) : undefined}
      onNext={next}
      notice={resume && loggedIn && step === 1 && form.story ? <Notice tone="success">Sua conta está pronta e o texto foi mantido. É só continuar.</Notice> : undefined}
    >
      {step === 0 ? <BasicsStep form={form} errors={errors} onChange={change} causes={causes} /> : <StoryStep form={form} errors={errors} onChange={change} cause={cause} />}

      {needLogin && (
        <div role="status" className="mt-6 rounded-2xl border border-hope/30 bg-hope-50 p-5 text-center">
          <p className="font-display text-lg font-bold text-trust">Ótimo começo! Agora crie sua conta</p>
          <p className="mt-1 text-sm text-muted">Seu texto fica salvo neste navegador. Abra o e-mail de confirmação por aqui também.</p>
          <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
            <ButtonLink href={`/cadastrar?next=${encodeURIComponent(RESUME)}`}>Criar conta grátis</ButtonLink>
            <ButtonLink href={`/entrar?next=${encodeURIComponent(RESUME)}`} variant="outline">Já tenho conta</ButtonLink>
          </div>
        </div>
      )}

      {owners && (
        <fieldset className="mt-6 rounded-2xl border border-hope/30 bg-hope-50 p-5" disabled={pending}>
          <legend className="sr-only">Quem está pedindo ajuda?</legend>
          <p className="font-display text-lg font-bold text-trust" aria-hidden>Quem está pedindo ajuda?</p>
          <div className="mt-3 grid gap-2">
            {[...owners.map((o) => ({ id: o.id, name: o.name })), ...(owners.some((o) => o.type === "pessoa_fisica") ? [] : [{ id: "new", name: "Eu, como pessoa física" }])].map((o) => (
              <button key={o.id} type="button" onClick={() => create(o.id)} className="min-h-12 rounded-xl border border-line bg-white px-4 text-left font-semibold text-trust hover:border-hope hover:text-hope-700">
                {o.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </WizardShell>
  );
}
