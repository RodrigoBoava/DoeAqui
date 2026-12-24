"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Check, ImageIcon, Lightbulb, Loader2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Notice } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { FundraiserForm } from "@/validation/fundraiser";
import type { Cause } from "./steps";

export const STEP_NAMES = ["O básico", "História", "Fotos", "Seus dados", "Revisar"] as const;

const TITLES = [
  { title: "Vamos começar pelo básico", text: "Leva menos de 5 minutos. Você pode mudar tudo depois." },
  { title: "Conte a história", text: "É ela que faz as pessoas quererem ajudar." },
  { title: "Mostre com fotos", text: "Arrecadações com foto passam muito mais confiança." },
  { title: "Quem é você?", text: "Só a nossa equipe vê estes dados. Isso protege você e quem doa." },
  { title: "Tudo certo?", text: "Confira como vai ficar e envie para a nossa revisão." },
];

const TIPS = [
  ["Um bom título diz quem precisa e do quê.", "Peça o valor real: some orçamentos, remédios e transporte.", "Dá para ajustar a meta antes de enviar."],
  ["Quem precisa de ajuda?", "O que aconteceu e como está hoje?", "Quanto custa cada coisa?", "O que muda se vocês conseguirem?"],
  ["Use fotos claras e recentes.", "A primeira foto é a capa.", "Não use imagens da internet nem criadas por IA."],
  ["O documento precisa estar legível, sem reflexo.", "A chave PIX deve estar no seu nome.", "Um laudo ou orçamento acelera a aprovação."],
  ["Depois do envio, nossa equipe confere tudo.", "Se faltar algo, avisamos aqui no painel.", "Aprovada, ela vai ao ar e você já pode divulgar."],
];

/** Moldura do assistente: progresso, passo atual, navegação e prévia ao vivo. */
export function WizardShell({
  step,
  maxStep,
  onStep,
  moved,
  form,
  cause,
  cover,
  error,
  notice,
  pending,
  onBack,
  onNext,
  nextLabel = "Continuar",
  nextDisabled = false,
  children,
}: {
  step: number;
  /** Último passo que já pode ser aberto pelo indicador. */
  maxStep: number;
  onStep: (step: number) => void;
  /** Só move o foco depois que a pessoa trocou de passo (não ao abrir a página). */
  moved: boolean;
  form: FundraiserForm;
  cause?: Cause;
  cover?: string | null;
  error?: string | null;
  notice?: ReactNode;
  pending: boolean;
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  children: ReactNode;
}) {
  const head = TITLES[step]!;
  const heading = useRef<HTMLHeadingElement>(null);
  // Só ao trocar de passo: focar a cada renderização roubaria o cursor de quem está digitando.
  useEffect(() => {
    if (moved) heading.current?.focus();
  }, [step, moved]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <Card className="p-5 sm:p-8">
        <nav aria-label="Passos">
          <ol className="flex gap-1.5 sm:gap-2">
            {STEP_NAMES.map((name, i) => (
              <li key={name} className="min-w-0 flex-1">
                <button
                  type="button"
                  disabled={i > maxStep || i === step || pending}
                  onClick={() => onStep(i)}
                  aria-current={i === step ? "step" : undefined}
                  aria-label={`Passo ${i + 1}: ${name}${i < step ? " (feito)" : ""}`}
                  className="block w-full py-2 text-left enabled:cursor-pointer"
                >
                  <span className={cn("block h-1.5 rounded-full transition-colors", i <= step ? "bg-hope" : "bg-line")} />
                  <span className={cn("mt-1.5 hidden items-center gap-1 truncate text-xs font-semibold sm:flex", i === step ? "text-hope-700" : "text-muted")}>
                    {i < step && <Check className="size-3 shrink-0" aria-hidden />} {name}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <p className="mt-1 text-xs font-semibold text-muted sm:hidden">Passo {step + 1} de {STEP_NAMES.length} · {STEP_NAMES[step]}</p>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending && !nextDisabled) onNext();
          }}
        >
          <div key={step} className="mt-5 animate-fade-in">
            <h2 ref={heading} tabIndex={-1} className="scroll-mt-28 text-2xl font-extrabold outline-none">{head.title}</h2>
            <p className="mt-1 text-muted">{head.text}</p>
            {notice && <div className="mt-5">{notice}</div>}
            <div className="mt-6">{children}</div>
          </div>
          {error && <Notice tone="danger" className="mt-6">{error}</Notice>}
          <div className="mt-8 flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
            {onBack ? (
              <Button variant="ghost" onClick={onBack} disabled={pending}><ArrowLeft aria-hidden /> Voltar</Button>
            ) : <span className="max-sm:hidden" />}
            <Button type="submit" size="lg" disabled={pending || nextDisabled}>
              {pending ? <><Loader2 className="animate-spin" aria-hidden /> Salvando…</> : <>{nextLabel} <ArrowRight aria-hidden /></>}
            </Button>
          </div>
        </form>
      </Card>

      <aside className="space-y-4 lg:sticky lg:top-24">
        <div className="rounded-[var(--radius-card)] bg-hope-50 p-5">
          <h3 className="flex items-center gap-2 text-base font-bold"><Lightbulb className="size-5 text-warmth" aria-hidden /> Dicas</h3>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-graphite marker:text-hope">
            {TIPS[step]!.map((t) => <li key={t}>{t}</li>)}
          </ul>
        </div>
        <Preview form={form} cause={cause} cover={cover} className="hidden lg:block" />
      </aside>
    </div>
  );
}

/** Como o card vai aparecer para quem doa. */
export function Preview({ form, cause, cover, className }: { form: FundraiserForm; cause?: Cause; cover?: string | null; className?: string }) {
  return (
    <div className={className}>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Prévia</p>
      <Card className="overflow-hidden">
        <div className="relative flex aspect-[4/3] items-center justify-center bg-hope-50 text-hope/40">
          {cover ? <Image src={cover} alt="Foto de capa escolhida" fill sizes="(min-width: 1024px) 320px, 100vw" className="object-cover" /> : <ImageIcon className="size-10" aria-hidden />}
          {cause && <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-trust">{cause.name}</span>}
        </div>
        <div className="p-4">
          <p className={cn("font-display font-bold leading-snug [overflow-wrap:anywhere]", form.title.trim() ? "text-trust" : "text-muted")}>{form.title.trim() || "O título aparece aqui"}</p>
          {form.city.trim() && <p className="mt-1 flex items-center gap-1 text-xs text-muted"><MapPin className="size-3.5" aria-hidden /> {form.city}{form.state && `/${form.state}`}</p>}
          <div className="mt-4 h-2 rounded-full bg-hope-100" />
          <p className="mt-2 text-sm"><strong className="text-trust">R$ 0</strong> <span className="text-muted">de R$ {(form.goalReais ?? 0).toLocaleString("pt-BR")}</span></p>
        </div>
      </Card>
    </div>
  );
}
