"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { saveIdentityAction, submitFundraiserAction, updateFundraiserAction } from "@/app/(site)/criar-arrecadacao/actions";
import { Notice } from "@/components/ui/primitives";
import type { FundraiserDraft } from "@/server/repositories/fundraiser";
import { basicsSchema, fieldErrors, storySchema, type FieldErrors, type FundraiserForm } from "@/validation/fundraiser";
import { IdentityStep } from "./identity-step";
import { PhotosStep } from "./photos-step";
import { Preview, WizardShell } from "./shell";
import { shrinkImage } from "./shrink-image";
import { BasicsStep, StoryStep, type Cause } from "./steps";

const OFFLINE = "Sem conexão. Confira sua internet e tente de novo.";
/** Limite de envio da hospedagem (4,5 MB), com folga. */
const MAX_UPLOAD = 4 * 1024 * 1024;

/** Assistente completo sobre um rascunho já salvo no banco. */
export function DraftWizard({ draft, causes }: { draft: FundraiserDraft; causes: Cause[] }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState(draft.form);
  const [saved, setSaved] = useState(draft.form);
  const [photos, setPhotos] = useState(draft.photos);
  const [declared, setDeclared] = useState(draft.owner.declared);
  const [step, setStep] = useState(draft.reviewMessage ? 0 : draft.photos.length === 0 ? 2 : draft.owner.complete ? 4 : 3);
  const [moved, setMoved] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();

  const { owner } = draft;
  const cause = causes.find((c) => c.id === form.categoryId);
  const checks = [
    { label: "Causa, título e meta", ok: Object.keys(fieldErrors(basicsSchema, form)).length === 0, step: 0 },
    { label: "História", ok: Object.keys(fieldErrors(storySchema, form)).length === 0, step: 1 },
    { label: "Pelo menos uma foto", ok: photos.length > 0, step: 2 },
    { label: owner.byCpf ? "Seus dados e documento" : "Cadastro da instituição", ok: owner.complete, step: 3 },
  ];
  const ready = checks.every((c) => c.ok);

  const go = (to: number) => {
    setMoved(true);
    setError(null);
    setErrors({});
    setStep(to);
  };
  const clearErrors = (fields: string[]) => {
    const left = Object.entries(errors).filter(([k]) => !fields.includes(k));
    setErrors(Object.fromEntries(left));
    if (left.length === 0) setError(null);
  };
  const change = (patch: Partial<FundraiserForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    clearErrors(Object.keys(patch));
  };

  const saveText = (then: number) => {
    const found = fieldErrors(step === 0 ? basicsSchema : storySchema, form);
    setErrors(found);
    if (Object.keys(found).length > 0) return setError("Falta pouco: confira os campos destacados.");
    if (JSON.stringify(form) === JSON.stringify(saved)) return go(then);
    startTransition(async () => {
      const r = await updateFundraiserAction(draft.id, form).catch(() => null);
      if (!r) return setError(OFFLINE);
      if (!r.ok) {
        setErrors(r.errors ?? {});
        return setError(r.error);
      }
      setSaved(form);
      go(then);
    });
  };

  const saveIdentity = () => {
    if (owner.ready || !owner.byCpf) return owner.complete ? go(4) : setError("Complete o cadastro da instituição para continuar.");
    const element = box.current?.querySelector("form");
    if (!element) return;
    const data = new FormData(element);
    data.set("campaign_id", draft.id);
    setError(null);
    startTransition(async () => {
      let total = 0;
      for (const key of ["document", "proof"]) {
        const file = data.get(key);
        if (!(file instanceof File) || file.size === 0) continue;
        const small = await shrinkImage(file);
        data.set(key, small);
        total += small.size;
      }
      if (total > MAX_UPLOAD) return setError("Os arquivos são grandes demais. Envie uma foto no lugar do PDF ou um PDF de até 4 MB.");
      const r = await saveIdentityAction(data).catch(() => null);
      if (!r) return setError(OFFLINE);
      if (!r.ok) {
        setErrors(r.errors ?? {});
        return setError(r.error);
      }
      router.refresh();
      go(4);
    });
  };

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const r = await submitFundraiserAction(draft.id).catch(() => null);
      if (!r) return setError(OFFLINE);
      if (!r.ok) return setError(r.error);
      window.scrollTo({ top: 0 });
      router.refresh();
    });
  };

  /** Voltar ou pular pelo indicador guarda o texto antes, se ele estiver válido. */
  const jump = (to: number) => {
    const textOk = Object.keys({ ...fieldErrors(basicsSchema, form), ...fieldErrors(storySchema, form) }).length === 0;
    if (step <= 1 && textOk && JSON.stringify(form) !== JSON.stringify(saved)) saveText(to);
    else go(to);
  };

  return (
    <div ref={box}>
      <WizardShell
        step={step}
        maxStep={4}
        onStep={jump}
        moved={moved}
        form={form}
        cause={cause}
        cover={photos[0]?.url}
        error={error}
        pending={pending || busy}
        onBack={step > 0 ? () => jump(step === 4 && owner.ready ? 2 : step - 1) : undefined}
        onNext={() => {
          if (step <= 1) saveText(step + 1);
          else if (step === 2) return photos.length > 0 ? go(owner.ready ? 4 : 3) : setError("Adicione pelo menos uma foto para continuar.");
          else if (step === 3) saveIdentity();
          else submit();
        }}
        nextLabel={step === 4 ? "Enviar para revisão" : "Continuar"}
        nextDisabled={step === 4 && !ready}
        notice={draft.reviewMessage && step === 0 ? <Notice tone="warning" title="A equipe pediu um ajuste">{draft.reviewMessage}</Notice> : undefined}
      >
        {step === 0 && <BasicsStep form={form} errors={errors} onChange={change} causes={causes} />}
        {step === 1 && <StoryStep form={form} errors={errors} onChange={change} cause={cause} />}
        {step === 2 && <PhotosStep campaignId={draft.id} photos={photos} onPhotos={(update) => { setPhotos(update); setError(null); }} onBusy={setBusy} />}
        {step === 3 && <IdentityStep owner={owner} errors={errors} declared={declared} onDeclared={setDeclared} onEdit={(field) => clearErrors([field])} />}
        {step === 4 && (
          <div className="space-y-6">
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {checks.map((c) => (
                <li key={c.label} className="flex items-center justify-between gap-3 p-3.5 text-sm">
                  <span className="flex items-center gap-2.5 font-semibold text-trust">
                    {c.ok ? <CheckCircle2 className="size-5 shrink-0 text-hope" aria-label="Pronto" role="img" /> : <Circle className="size-5 shrink-0 text-danger" aria-label="Falta" role="img" />}
                    {c.label}
                  </span>
                  <button type="button" onClick={() => jump(c.step)} className="min-h-9 shrink-0 px-2 font-semibold text-hope hover:underline">{c.ok ? "Editar" : "Completar"}<span className="sr-only"> {c.label}</span></button>
                </li>
              ))}
            </ul>
            <Preview form={form} cause={cause} cover={photos[0]?.url} className="lg:hidden" />
            <div>
              <h3 className="font-bold">História</h3>
              <p className="mt-1 line-clamp-6 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{form.story}</p>
              <p className="mt-3 text-sm"><strong className="text-trust">O dinheiro vai para: </strong>{form.objective}</p>
            </div>
          </div>
        )}
      </WizardShell>
    </div>
  );
}
