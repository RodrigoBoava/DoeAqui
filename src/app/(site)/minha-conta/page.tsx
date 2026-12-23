import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { HeartHandshake } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import { StatusBadge } from "@/components/layout/dashboard-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Field, Input } from "@/components/ui/form";
import { Card, Container, EmptyState, Skeleton } from "@/components/ui/primitives";
import { formatBRL } from "@/lib/money";
import { getServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { isStaff, requireUser } from "@/server/auth";
import { cancelRecurringAction, updatePreferencesAction } from "./actions";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };

export default function AccountPage({ searchParams }: PageProps<"/minha-conta">) {
  return (
    <Container className="py-10 sm:py-14">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <FlashMessage searchParams={searchParams} />
        <Account />
      </Suspense>
    </Container>
  );
}

type DonationRow = {
  id: string;
  amount_cents: number;
  status: string;
  created_at: string;
  is_public_anonymous: boolean;
  campaign: { title: string; slug: string } | null;
  receipt: { id: string; receipt_number: string }[] | { id: string; receipt_number: string } | null;
};

async function Account() {
  const user = await requireUser("/minha-conta");
  const db = (await getServerClient())!;
  const [{ data: donations }, { data: profile }, { data: recurring }] = await Promise.all([
    db
      .from("donations")
      .select("id, amount_cents, status, created_at, is_public_anonymous, campaign:campaigns(title, slug), receipt:receipts(id, receipt_number)")
      // O RLS mostra TODAS as doações à equipe financeira; aqui só entram as da própria pessoa.
      .eq("donor_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100),
    db.from("profiles").select("display_name, accepts_email_updates, donate_anonymously_by_default").eq("id", user.id).maybeSingle(),
    db.from("recurring_donations").select("id, amount_cents, status, next_charge_at").eq("donor_user_id", user.id).neq("status", "cancelled"),
  ]);
  const rows = (donations ?? []) as unknown as DonationRow[];
  const confirmedTotal = rows.filter((d) => d.status === "paid").reduce((s, d) => s + Number(d.amount_cents), 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Olá{user.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
          <p className="mt-1 text-muted">{user.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isStaff(user) && <ButtonLink href="/admin" variant="outline" size="sm">Administração</ButtonLink>}
          <ButtonLink href="/painel" variant="outline" size="sm">Minhas arrecadações</ButtonLink>
          <form action={signOutAction}>
            <Button type="submit" variant="ghost" size="sm">Sair</Button>
          </form>
        </div>
      </div>

      <section aria-labelledby="doacoes">
        <div className="flex items-baseline justify-between">
          <h2 id="doacoes" className="text-xl font-bold">Minhas doações</h2>
          {confirmedTotal > 0 && <p className="text-sm text-muted">Total confirmado: <strong className="text-trust">{formatBRL(confirmedTotal)}</strong></p>}
        </div>
        {rows.length === 0 ? (
          <div className="mt-4">
            <EmptyState icon={<HeartHandshake />} title="Você ainda não fez doações" action={<ButtonLink href="/campanhas">Encontrar uma campanha</ButtonLink>} />
          </div>
        ) : (
          <Card className="mt-4 overflow-x-auto" role="region" aria-label="Minhas doações" tabIndex={0}>
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th scope="col" className="p-4">Campanha</th>
                  <th scope="col" className="p-4">Data</th>
                  <th scope="col" className="p-4">Valor</th>
                  <th scope="col" className="p-4">Status</th>
                  <th scope="col" className="p-4">Recibo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((d) => {
                  const receipt = Array.isArray(d.receipt) ? d.receipt[0] : d.receipt;
                  return (
                    <tr key={d.id}>
                      <td className="p-4">
                        {d.campaign ? <Link href={`/campanhas/${d.campaign.slug}`} className="font-semibold text-trust hover:underline">{d.campaign.title}</Link> : "—"}
                        <span className="block text-xs text-muted">{d.is_public_anonymous ? "Exibido como anônimo" : "Nome exibido publicamente"}</span>
                      </td>
                      <td className="p-4">{formatDateTime(d.created_at)}</td>
                      <td className="p-4 font-semibold">{formatBRL(Number(d.amount_cents))}</td>
                      <td className="p-4"><StatusBadge status={d.status} /></td>
                      <td className="p-4">
                        {receipt ? <Link href={`/minha-conta/recibos/${receipt.id}`} className="font-semibold text-hope hover:underline">{receipt.receipt_number}</Link> : <span className="text-muted">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      {(recurring ?? []).length > 0 && (
        <section aria-labelledby="recorrentes">
          <h2 id="recorrentes" className="text-xl font-bold">Doações recorrentes</h2>
          <ul className="mt-4 space-y-2">
            {(recurring ?? []).map((r) => (
              <li key={r.id as string} className="flex items-center justify-between rounded-xl border border-line bg-white p-4 text-sm">
                <span>{formatBRL(Number(r.amount_cents))} por mês · <StatusBadge status={r.status as string} /></span>
                <form action={cancelRecurringAction}>
                  <input type="hidden" name="id" value={r.id as string} />
                  <Button type="submit" variant="outline" size="sm">Cancelar</Button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="preferencias">
        <h2 id="preferencias" className="text-xl font-bold">Preferências e privacidade</h2>
        <Card className="mt-4 p-5">
          <form action={updatePreferencesAction} className="space-y-4">
            <Field id="display_name" label="Nome de exibição">
              <Input id="display_name" name="display_name" maxLength={80} defaultValue={(profile?.display_name as string | null) ?? ""} />
            </Field>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="donate_anonymously_by_default" defaultChecked={Boolean(profile?.donate_anonymously_by_default)} className="size-4 accent-[var(--color-hope)]" />
              Doar como anônimo por padrão
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="accepts_email_updates" defaultChecked={Boolean(profile?.accepts_email_updates)} className="size-4 accent-[var(--color-hope)]" />
              Receber novidades das campanhas que apoiei
            </label>
            <Button type="submit" size="sm">Salvar</Button>
          </form>
          <p className="mt-4 text-xs text-muted">
            Para acessar, corrigir ou excluir seus dados, use o <Link href="/privacidade/solicitacao" className="text-hope underline">canal do titular</Link>.
          </p>
        </Card>
      </section>
    </div>
  );
}
