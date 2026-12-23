"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Copy, Loader2, PartyPopper, QrCode } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { describedBy, Field, Input, Textarea } from "@/components/ui/form";
import { Card, Notice } from "@/components/ui/primitives";
import { isValidCnpj, isValidCpf, onlyDigits } from "@/lib/documents";
import { formatBRL, parseBRLToCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { DonationSettings } from "@/validation/donation";
import { createDonationAction, getDonationStatusAction, simulateSandboxPaymentAction } from "./actions";

const formSchema = z.object({
  preset: z.string(),
  otherAmount: z.string().optional(),
  method: z.enum(["pix", "credit_card"]),
  donorName: z.string().trim().min(2, "Informe seu nome completo").max(160),
  donorEmail: z.string().trim().email("Informe um e-mail válido"),
  donorDocument: z
    .string()
    .refine((v) => {
      const d = onlyDigits(v);
      return d.length === 11 ? isValidCpf(d) : d.length === 14 ? isValidCnpj(d) : false;
    }, "Informe um CPF ou CNPJ válido"),
  showNamePublicly: z.boolean(),
  publicDisplayName: z.string().max(80).optional(),
  publicMessage: z.string().max(280).optional(),
  acceptedDonationPolicy: z.boolean().refine((v) => v, "É necessário aceitar a Política de Doações"),
});

type FormValues = z.infer<typeof formSchema>;

type Success = {
  donationId: string;
  idempotencyKey: string;
  pixCopyPaste: string | null;
  pixQrCodeBase64: string | null;
  checkoutUrl: string | null;
  sandbox: boolean;
  amountCents: number;
};

function newKey() {
  return crypto.randomUUID() + crypto.randomUUID().slice(0, 8);
}

export function DonationForm({
  campaignId,
  campaignSlug,
  settings,
  defaultName,
  defaultEmail,
}: {
  campaignId: string;
  campaignSlug: string;
  settings: DonationSettings;
  defaultName: string;
  defaultEmail: string;
}) {
  // Uma chave por tentativa: reenvios (duplo clique, rede instável) não criam cobrança duplicada.
  // Só é trocada quando o servidor responde que a tentativa falhou; sem isso, a chave antiga
  // ficaria presa a uma doação sem cobrança e nenhuma nova tentativa funcionaria.
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);

  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState<Success | null>(null);
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      preset: String(settings.suggestedAmountsCents[1] ?? settings.suggestedAmountsCents[0] ?? 2500),
      method: "pix",
      donorName: defaultName,
      donorEmail: defaultEmail,
      donorDocument: "",
      showNamePublicly: false,
      acceptedDonationPolicy: false,
    },
  });

  const [preset, showName, method, otherAmount] = useWatch({
    control,
    name: ["preset", "showNamePublicly", "method", "otherAmount"],
  });
  const otherCents = parseBRLToCents(otherAmount ?? "");
  const amountCents = preset === "other" ? otherCents : Number(preset);

  const onSubmit = (values: FormValues) => {
    setServerError(null);
    const cents = values.preset === "other" ? parseBRLToCents(values.otherAmount ?? "") : Number(values.preset);
    if (!cents || cents < settings.minAmountCents || cents > settings.maxAmountCents) {
      setError("otherAmount", {
        message: `Informe um valor entre ${formatBRL(settings.minAmountCents)} e ${formatBRL(settings.maxAmountCents)}`,
      });
      return;
    }
    startTransition(async () => {
      const result = await createDonationAction({
        campaignId,
        amountCents: cents,
        method: values.method,
        donorName: values.donorName,
        donorEmail: values.donorEmail,
        donorDocument: values.donorDocument,
        showNamePublicly: values.showNamePublicly,
        publicDisplayName: values.publicDisplayName,
        publicMessage: values.publicMessage,
        idempotencyKey: idempotencyKey,
        acceptedDonationPolicy: true,
      }).catch(() => null);
      if (!result) {
        // Sem resposta (rede): mantém a chave, porque a cobrança pode ter sido criada.
        setServerError("Sem conexão com o servidor. Confira sua internet e tente de novo; você não será cobrado duas vezes.");
        return;
      }
      if (!result.ok) {
        setIdempotencyKey(newKey());
        setServerError(result.error);
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (field in values) setError(field as keyof FormValues, { message: messages[0] });
        }
        return;
      }
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }
      setSuccess({ ...result, idempotencyKey: idempotencyKey, amountCents: cents });
    });
  };

  if (success) return <PixPayment data={success} campaignSlug={campaignSlug} />;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <Card className="p-5 sm:p-6">
        <fieldset>
          <legend className="text-base font-bold text-trust">Quanto você quer doar?</legend>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {[...settings.suggestedAmountsCents.map(String), "other"].map((value) => (
              <label key={value} className="cursor-pointer">
                <input type="radio" value={value} {...register("preset")} className="peer sr-only" />
                <span
                  className={cn(
                    "flex h-12 items-center justify-center rounded-xl border border-line bg-white text-sm font-bold text-trust transition-colors",
                    "peer-checked:border-hope peer-checked:bg-hope peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-hope peer-focus-visible:ring-offset-2",
                  )}
                >
                  {value === "other" ? "Outro" : formatBRL(Number(value), { compact: true })}
                </span>
              </label>
            ))}
          </div>
          {preset === "other" && (
            <Field id="otherAmount" label="Outro valor (R$)" error={errors.otherAmount?.message} className="mt-4" required>
              <Input
                id="otherAmount"
                inputMode="decimal"
                placeholder="Ex.: 35,00"
                autoFocus
                aria-invalid={Boolean(errors.otherAmount)}
                aria-describedby={describedBy("otherAmount", errors.otherAmount)}
                {...register("otherAmount")}
              />
            </Field>
          )}
        </fieldset>

        {settings.cardEnabled && (
          <fieldset className="mt-6">
            <legend className="text-sm font-semibold text-trust">Forma de pagamento</legend>
            <div className="mt-2 flex gap-2">
              {(["pix", "credit_card"] as const).map((m) => (
                <label key={m} className="cursor-pointer">
                  <input type="radio" value={m} {...register("method")} className="peer sr-only" />
                  <span className="inline-block rounded-full border border-line px-4 py-2 text-sm font-semibold peer-checked:border-hope peer-checked:bg-hope-50 peer-checked:text-hope-700 peer-focus-visible:ring-2 peer-focus-visible:ring-hope">
                    {m === "pix" ? "PIX" : "Cartão de crédito"}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </Card>

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="text-base font-bold">Seus dados</h2>
        <Field id="donorName" label="Nome completo" error={errors.donorName?.message} required>
          <Input id="donorName" autoComplete="name" aria-invalid={Boolean(errors.donorName)} aria-describedby={describedBy("donorName", errors.donorName)} {...register("donorName")} />
        </Field>
        <Field id="donorEmail" label="E-mail" hint="Identifica sua doação. O recibo fica disponível em Minha conta." error={errors.donorEmail?.message} required>
          <Input id="donorEmail" type="email" autoComplete="email" aria-invalid={Boolean(errors.donorEmail)} aria-describedby={describedBy("donorEmail", errors.donorEmail, true)} {...register("donorEmail")} />
        </Field>
        <Field
          id="donorDocument"
          label="CPF ou CNPJ"
          hint="Exigido pelo meio de pagamento. Repassado ao gateway e não armazenado pela plataforma."
          error={errors.donorDocument?.message}
          required
        >
          <Input id="donorDocument" inputMode="numeric" autoComplete="off" aria-invalid={Boolean(errors.donorDocument)} aria-describedby={describedBy("donorDocument", errors.donorDocument, true)} {...register("donorDocument")} />
        </Field>
      </Card>

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="text-base font-bold">Como você quer aparecer?</h2>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--color-hope)]" {...register("showNamePublicly")} />
          <span>
            Mostrar meu nome na lista pública de apoiadores.
            <span className="block text-xs text-muted">
              Desmarcado, você aparece como “Doador anônimo”. O anonimato é público: a associação e o meio de pagamento
              continuam sabendo quem doou, como exige a lei.
            </span>
          </span>
        </label>
        {showName && (
          <Field id="publicDisplayName" label="Nome exibido" hint="Opcional. Se vazio, mostramos seu primeiro nome.">
            <Input id="publicDisplayName" maxLength={80} {...register("publicDisplayName")} />
          </Field>
        )}
        <Field id="publicMessage" label="Mensagem de apoio (opcional)" hint="Até 280 caracteres. Pode aparecer na campanha.">
          <Textarea id="publicMessage" maxLength={280} rows={3} {...register("publicMessage")} />
        </Field>
      </Card>

      <div className="space-y-4">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-[var(--color-hope)]"
            aria-invalid={Boolean(errors.acceptedDonationPolicy)}
            {...register("acceptedDonationPolicy")}
          />
          <span>
            Li e aceito a{" "}
            <Link href="/politica-de-doacoes" target="_blank" className="font-semibold text-hope underline">
              Política de Doações
            </Link>{" "}
            e a{" "}
            <Link href="/politica-de-reembolso" target="_blank" className="font-semibold text-hope underline">
              Política de Reembolsos
            </Link>
            .
          </span>
        </label>
        {errors.acceptedDonationPolicy && (
          <p className="text-xs font-medium text-danger" role="alert">
            {errors.acceptedDonationPolicy.message}
          </p>
        )}

        {serverError && <Notice tone="danger">{serverError}</Notice>}

        <Button type="submit" variant="accent" size="lg" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <QrCode aria-hidden />}
          {pending
            ? "Gerando pagamento…"
            : `Doar ${amountCents ? formatBRL(amountCents) : ""} ${method === "pix" ? "com PIX" : "com cartão"}`}
        </Button>
      </div>
    </form>
  );
}

/** Situações em que o pagamento não vai mais ser confirmado. */
const CLOSED = ["failed", "expired", "cancelled"];

function PixPayment({ data, campaignSlug }: { data: Success; campaignSlug: string }) {
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<string>("pending");
  const [simulating, setSimulating] = useState(false);

  // Consulta periódica: a confirmação vem do servidor (webhook), nunca do navegador.
  useEffect(() => {
    if (status === "paid" || CLOSED.includes(status)) return;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const r = await getDonationStatusAction({ donationId: data.donationId, idempotencyKey: data.idempotencyKey }).catch(() => null);
      if (r?.status) setStatus(r.status);
    }, 5000);
    return () => clearInterval(timer);
  }, [data.donationId, data.idempotencyKey, status]);

  if (status === "paid") {
    return (
      <Card className="p-8 text-center animate-fade-in" role="status">
        <PartyPopper className="mx-auto size-10 text-hope" aria-hidden />
        <h2 className="mt-4 text-2xl font-bold">Doação confirmada. Obrigado!</h2>
        <p className="mt-2 text-muted">
          Recebemos a confirmação do pagamento de {formatBRL(data.amountCents)}. Seu recibo está disponível em Minha conta.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <ButtonLink href="/minha-conta">Ver meu recibo</ButtonLink>
          <ButtonLink href={`/campanhas/${campaignSlug}#prestacao-de-contas`} variant="outline">
            Acompanhar a campanha
          </ButtonLink>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8">
      {data.sandbox && (
        <Notice tone="warning" title="Ambiente de testes (sandbox)" className="mb-6">
          Nenhum dinheiro real é movimentado. O código abaixo não é um PIX válido.
        </Notice>
      )}
      <h2 className="text-xl font-bold">Pague {formatBRL(data.amountCents)} com PIX</h2>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
        <li>Abra o app do seu banco e escolha PIX “copia e cola” ou “ler QR Code”.</li>
        <li>Confira o valor e o recebedor antes de confirmar.</li>
        <li>Esta página atualiza sozinha quando o pagamento for confirmado.</li>
      </ol>

      {data.pixQrCodeBase64 && (
        // eslint-disable-next-line @next/next/no-img-element -- imagem base64 gerada pelo gateway
        <img
          src={`data:image/png;base64,${data.pixQrCodeBase64}`}
          alt="QR Code do PIX"
          className="mx-auto mt-6 size-56 rounded-xl border border-line"
        />
      )}

      {data.pixCopyPaste && (
        <div className="mt-6">
          <label htmlFor="pix-code" className="text-sm font-semibold text-trust">
            Código PIX copia e cola
          </label>
          <div className="mt-1.5 flex gap-2">
            <Input id="pix-code" readOnly value={data.pixCopyPaste} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(data.pixCopyPaste!);
                  setCopied(true);
                } catch {
                  // Navegador sem permissão de cópia (comum dentro de apps): seleciona para copiar à mão.
                  document.querySelector<HTMLInputElement>("#pix-code")?.select();
                }
              }}
              aria-live="polite"
            >
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copiado" : "Copiar"}
            </Button>
          </div>
        </div>
      )}

      <p className="mt-6 flex items-center gap-2 text-sm text-muted" role="status" aria-live="polite">
        {!CLOSED.includes(status) && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {CLOSED.includes(status)
          ? "O pagamento não foi concluído. Você pode tentar novamente."
          : "Aguardando a confirmação do pagamento…"}
      </p>

      {data.sandbox && (
        <Button
          variant="institutional"
          className="mt-6 w-full"
          disabled={simulating}
          onClick={async () => {
            setSimulating(true);
            await simulateSandboxPaymentAction({ donationId: data.donationId, idempotencyKey: data.idempotencyKey });
            const r = await getDonationStatusAction({ donationId: data.donationId, idempotencyKey: data.idempotencyKey });
            if (r.status) setStatus(r.status);
            setSimulating(false);
          }}
        >
          Simular pagamento confirmado (sandbox)
        </Button>
      )}
    </Card>
  );
}
