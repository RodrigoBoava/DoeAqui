"use client";

import { useState } from "react";
import { FileCheck2, Lock, Upload } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { describedBy, Field, Input } from "@/components/ui/form";
import { Notice } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { FundraiserDraft } from "@/server/repositories/fundraiser";
import { maskCpfInput, type FieldErrors } from "@/validation/fundraiser";

/** Só o que a equipe precisa para confirmar quem pede. Lido pelo assistente via FormData. */
export function IdentityStep({ owner, errors, declared, onDeclared, onEdit }: { owner: FundraiserDraft["owner"]; errors: FieldErrors; declared: boolean; onDeclared: (v: boolean) => void; onEdit: (field: string) => void }) {
  const [cpf, setCpf] = useState("");
  if (owner.ready) {
    return <Notice tone="success" title="Nada a preencher aqui">{owner.status === "approved" ? "Seu cadastro já foi verificado." : "Seu cadastro já está em análise."}</Notice>;
  }
  if (!owner.byCpf) {
    return (
      <Notice tone={owner.complete ? "success" : "warning"} title={owner.name}>
        <p>{owner.complete ? "Os dados da instituição estão completos." : "Instituições enviam CNPJ e documentos no cadastro. Complete e volte para cá; esta arrecadação fica salva."}</p>
        <ButtonLink href={`/painel/organizacao/${owner.organizationId}`} size="sm" variant="outline" className="mt-3">Abrir cadastro da instituição</ButtonLink>
      </Notice>
    );
  }
  const has = (type: string) => owner.documents.filter((d) => d.type === type).at(-1)?.name;
  return (
    <div className="space-y-5" onChange={(e) => onEdit((e.target as unknown as HTMLInputElement).name)}>
      {owner.message && <Notice tone="warning" title="A equipe pediu um ajuste">{owner.message}</Notice>}
      <Field id="name" label="Seu nome completo" hint="Aparece como responsável pela arrecadação." error={errors.name}>
        <Input id="name" name="name" autoComplete="name" maxLength={160} defaultValue={owner.responsibleName || owner.name} aria-invalid={Boolean(errors.name)} aria-describedby={describedBy("name", errors.name, true)} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="cpf" label="CPF" hint={owner.hasCpf ? "Já informado. Preencha só se quiser trocar." : undefined} error={errors.cpf}>
          <Input id="cpf" name="cpf" inputMode="numeric" autoComplete="off" placeholder={owner.hasCpf ? "•••.•••.•••-••" : "000.000.000-00"} value={cpf} onChange={(e) => setCpf(maskCpfInput(e.target.value))} aria-invalid={Boolean(errors.cpf)} aria-describedby={describedBy("cpf", errors.cpf, owner.hasCpf)} />
        </Field>
        <Field id="phone" label="WhatsApp (opcional)">
          <Input id="phone" name="phone" type="tel" autoComplete="tel-national" maxLength={30} />
        </Field>
      </div>
      <Field id="pix" label="Chave PIX no seu nome" hint="Para onde vão os repasses. Pode ser CPF, celular, e-mail ou chave aleatória." error={errors.pix}>
        <Input id="pix" name="pix" autoComplete="off" maxLength={120} defaultValue={owner.pixKey} aria-invalid={Boolean(errors.pix)} aria-describedby={describedBy("pix", errors.pix, true)} />
      </Field>
      <FilePicker id="document" label="Foto do seu RG ou CNH" sent={has("responsible_id")} error={errors.document} />
      <FilePicker id="proof" label="Laudo, orçamento ou outro comprovante (opcional)" sent={has("activity_evidence")} error={errors.proof} />
      <div>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-4 text-sm">
          <input type="checkbox" name="declaration" checked={declared} onChange={(e) => onDeclared(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--color-hope)]" />
          <span>
            Declaro que as informações são verdadeiras, que tenho autorização de quem vai receber a ajuda (ou do responsável legal) e que usarei o dinheiro só para o que foi descrito, com comprovantes.
          </span>
        </label>
        {errors.declaration && <p className="mt-1.5 text-xs font-medium text-danger" role="alert">{errors.declaration}</p>}
      </div>
      <p className="flex items-center gap-2 text-xs text-muted"><Lock className="size-4 shrink-0 text-hope" aria-hidden /> CPF, PIX e documentos nunca aparecem no site.</p>
    </div>
  );
}

function FilePicker({ id, label, sent, error }: { id: string; label: string; sent?: string; error?: string }) {
  const [name, setName] = useState<string | null>(null);
  const done = name ?? sent;
  return (
    <div>
      <label htmlFor={id} className={cn("flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border border-dashed p-4 transition-colors focus-within:ring-2 focus-within:ring-hope", done ? "border-hope/40 bg-hope-50" : "border-line bg-white hover:border-hope", error && "border-danger")}>
        {done ? <FileCheck2 className="size-6 shrink-0 text-hope" aria-hidden /> : <Upload className="size-6 shrink-0 text-hope" aria-hidden />}
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-trust">{label}</span>
          <span className="block truncate text-xs text-muted">{done ? `${done} · toque para trocar` : "Toque para escolher. Foto ou PDF."}</span>
        </span>
        <input id={id} name={id} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} onChange={(e) => setName(e.target.files?.[0]?.name ?? null)} />
      </label>
      {error && <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-danger" role="alert">{error}</p>}
    </div>
  );
}
