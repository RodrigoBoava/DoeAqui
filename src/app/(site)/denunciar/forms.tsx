"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/primitives";
import { submitComplaintAction, submitPrivacyRequestAction } from "./actions";

export function ComplaintForm({ campaignSlug }: { campaignSlug?: string }) {
  const [state, action, pending] = useActionState(submitComplaintAction, undefined);
  if (state?.ok) {
    return <Notice tone="success" title="Denúncia registrada">Obrigado. Nossa equipe vai analisar e, se necessário, suspender a campanha.</Notice>;
  }
  return (
    <form action={action} className="space-y-4">
      <Field id="campaignSlug" label="Endereço (slug) da campanha" hint="Preenchido automaticamente quando você vem da página da campanha.">
        <Input id="campaignSlug" name="campaignSlug" defaultValue={state?.values?.campaignSlug ?? campaignSlug} />
      </Field>
      <Field id="reason" label="Motivo" required>
        <Select key={state?.values?.reason} id="reason" name="reason" required defaultValue={state?.values?.reason ?? ""}>
          <option value="" disabled>Selecione</option>
          <option value="fraude">Suspeita de fraude</option>
          <option value="informacao_falsa">Informação falsa</option>
          <option value="imagem_nao_autorizada">Imagem não autorizada ou falsa</option>
          <option value="maus_tratos">Maus-tratos</option>
          <option value="uso_indevido_recursos">Uso indevido dos recursos</option>
          <option value="dados_pessoais_expostos">Dados pessoais expostos</option>
          <option value="outro">Outro</option>
        </Select>
      </Field>
      <Field id="description" label="Descreva o que aconteceu" required>
        <Textarea id="description" name="description" required minLength={10} maxLength={5000} defaultValue={state?.values?.description} />
      </Field>
      <Field id="email" label="Seu e-mail (opcional)" hint="Para retornarmos, se necessário.">
        <Input id="email" name="email" type="email" defaultValue={state?.values?.email} />
      </Field>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <Button type="submit" disabled={pending}>Enviar denúncia</Button>
    </form>
  );
}

export function PrivacyRequestForm() {
  const [state, action, pending] = useActionState(submitPrivacyRequestAction, undefined);
  if (state?.ok) {
    return <Notice tone="success" title="Solicitação registrada">Responderemos no e-mail informado dentro do prazo legal.</Notice>;
  }
  return (
    <form action={action} className="space-y-4">
      <Field id="email" label="E-mail cadastrado" required>
        <Input id="email" name="email" type="email" required defaultValue={state?.values?.email} />
      </Field>
      <Field id="type" label="Tipo de solicitação" required>
        <Select key={state?.values?.type} id="type" name="type" required defaultValue={state?.values?.type ?? "access"}>
          <option value="access">Acesso aos meus dados</option>
          <option value="correction">Correção</option>
          <option value="deletion">Eliminação</option>
          <option value="portability">Portabilidade</option>
          <option value="consent_revocation">Revogar consentimento</option>
          <option value="information">Informações sobre compartilhamento</option>
        </Select>
      </Field>
      <Field id="details" label="Detalhes (opcional)">
        <Textarea id="details" name="details" maxLength={4000} defaultValue={state?.values?.details} />
      </Field>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <Button type="submit" disabled={pending}>Enviar solicitação</Button>
    </form>
  );
}
