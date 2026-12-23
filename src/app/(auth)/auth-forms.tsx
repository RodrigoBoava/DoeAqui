"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Notice } from "@/components/ui/primitives";
import {
  requestPasswordResetAction,
  signInAction,
  signUpAction,
  startMfaEnrollmentAction,
  updatePasswordAction,
  verifyMfaAction,
  type MfaState,
} from "./actions";

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" className="w-full" size="lg" disabled={pending}>
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signInAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field id="email" label="E-mail" required>
        <Input id="email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} required />
      </Field>
      <Field id="password" label="Senha" required>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <Submit pending={pending}>Entrar</Submit>
      <p className="text-center text-sm">
        <Link href="/recuperar-senha" className="text-hope hover:underline">
          Esqueci minha senha
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signUpAction, undefined);
  if (state?.success) return <Notice tone="success">{state.success}</Notice>;
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field id="fullName" label="Nome completo" error={fe.fullName} required>
        <Input id="fullName" name="fullName" defaultValue={state?.values?.fullName} autoComplete="name" required />
      </Field>
      <Field id="email" label="E-mail" error={fe.email} required>
        <Input id="email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} required />
      </Field>
      <Field id="password" label="Senha" hint="Mínimo de 10 caracteres, com letras e números." error={fe.password} required>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="acceptTerms" defaultChecked={state?.values?.acceptTerms === "on"} required className="mt-1 size-4 accent-[var(--color-hope)]" />
        <span>
          Li e aceito os{" "}
          <Link href="/termos-de-uso" target="_blank" className="font-semibold text-hope underline">
            Termos de Uso
          </Link>{" "}
          e a{" "}
          <Link href="/politica-de-privacidade" target="_blank" className="font-semibold text-hope underline">
            Política de Privacidade
          </Link>
          .
        </span>
      </label>
      {fe.acceptTerms && <p className="text-xs text-danger">{fe.acceptTerms}</p>}
      <label className="flex items-start gap-3 text-sm text-muted">
        <input type="checkbox" name="marketing" defaultChecked={state?.values?.marketing === "on"} className="mt-1 size-4 accent-[var(--color-hope)]" />
        Quero receber notícias das campanhas que apoiei por e-mail (opcional).
      </label>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <Submit pending={pending}>Criar conta</Submit>
    </form>
  );
}

export function ResetRequestForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, undefined);
  if (state?.success) return <Notice tone="success">{state.success}</Notice>;
  return (
    <form action={action} className="space-y-4">
      <Field id="email" label="E-mail da conta" required>
        <Input id="email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} required />
      </Field>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <Submit pending={pending}>Enviar link</Submit>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePasswordAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field id="password" label="Nova senha" hint="Mínimo de 10 caracteres, com letras e números." required>
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field id="confirm" label="Confirme a nova senha" required>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <Submit pending={pending}>Salvar nova senha</Submit>
    </form>
  );
}

export function MfaForm({ next, hasFactor }: { next: string; hasFactor: boolean }) {
  const [enroll, setEnroll] = useState<MfaState>(undefined);
  const [loading, setLoading] = useState(false);
  const [state, action, pending] = useActionState(verifyMfaAction, undefined);

  if (!hasFactor && !enroll?.factorId) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted">
          A área administrativa exige verificação em duas etapas. Use um app autenticador (Google Authenticator,
          Microsoft Authenticator, 1Password, etc.).
        </p>
        {enroll?.error && <Notice tone="danger">{enroll.error}</Notice>}
        <Button
          className="w-full"
          size="lg"
          disabled={loading}
          onClick={async () => {
            setLoading(true);
            setEnroll(await startMfaEnrollmentAction());
            setLoading(false);
          }}
        >
          {loading && <Loader2 className="animate-spin" aria-hidden />} Configurar autenticador
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="factorId" value={enroll?.factorId ?? state?.factorId ?? ""} />
      {enroll?.qrCode && (
        <div className="rounded-xl border border-line p-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- QR em data URI gerado pelo Supabase */}
          <img src={enroll.qrCode} alt="QR Code para o app autenticador" className="mx-auto size-48" />
          <p className="mt-2 text-xs text-muted">
            Não consegue ler? Digite a chave: <code className="break-all font-mono">{enroll.secret}</code>
          </p>
        </div>
      )}
      <Field id="code" label="Código de 6 dígitos" required>
        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required />
      </Field>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <Submit pending={pending}>Verificar</Submit>
    </form>
  );
}
