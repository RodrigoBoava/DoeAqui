import type { Metadata } from "next";
import { Suspense } from "react";
import { InfoPage } from "@/components/layout/info-page";
import { Card, Skeleton } from "@/components/ui/primitives";
import { formatBRL } from "@/lib/money";
import { getPlatformImpact } from "@/server/repositories/public-data";

export const metadata: Metadata = {
  title: "Transparência financeira",
  description: "Como registramos e publicamos cada movimentação financeira das campanhas.",
};

export default function TransparencyPage() {
  return (
    <InfoPage title="Transparência financeira" intro="Os números abaixo são calculados em tempo real a partir do livro financeiro.">
      <Suspense fallback={<Skeleton className="h-40" />}>
        <Numbers />
      </Suspense>
      <h2>O que você pode verificar em cada campanha</h2>
      <ul>
        <li>Total de doações confirmadas pelo meio de pagamento e quantidade de doações.</li>
        <li>Estornos e contestações (chargebacks).</li>
        <li>Taxas cobradas pelo meio de pagamento.</li>
        <li>Despesas pagas, com categoria, fornecedor, data e, quando autorizado, comprovante.</li>
        <li>Repasses ao beneficiário e saldo ainda não utilizado.</li>
        <li>Atualizações e relatórios de prestação de contas.</li>
      </ul>
      <h2>Como o livro financeiro funciona</h2>
      <p>
        Não existe um campo de total arrecadado que alguém possa editar. Cada movimentação é um lançamento individual,
        em centavos, com data, origem, destino, responsável e referência externa. Lançamentos confirmados não podem ser
        apagados nem alterados, nem por administradores. Correções são feitas por lançamentos de reversão ou ajuste,
        sempre com justificativa registrada.
      </p>
      <h2>Saldo da campanha não é saldo bancário</h2>
      <p>
        O saldo exibido em cada campanha é contábil: indica quanto das doações daquela campanha ainda não foi usado. O
        dinheiro fica na conta institucional da associação, que faz a conciliação com o extrato bancário e com o gateway.
      </p>
      <h2>O que nunca publicamos</h2>
      <p>
        CPF, RG, endereço residencial, dados bancários e documentos pessoais de beneficiários e doadores. Comprovantes só
        são publicados quando não contêm dados pessoais.
      </p>
    </InfoPage>
  );
}

async function Numbers() {
  const impact = await getPlatformImpact();
  if (!impact) return <p className="text-muted">Os indicadores serão exibidos quando a plataforma estiver em operação.</p>;
  const items = [
    { label: "Arrecadado (líquido de estornos)", value: formatBRL(impact.netRaisedCents) },
    { label: "Doações confirmadas", value: impact.paidDonations.toLocaleString("pt-BR") },
    { label: "Despesas comprovadas", value: formatBRL(impact.expensesDocumentedCents) },
    { label: "Campanhas ativas", value: impact.publishedCampaigns.toLocaleString("pt-BR") },
    { label: "Campanhas concluídas", value: impact.completedCampaigns.toLocaleString("pt-BR") },
    { label: "Beneficiários verificados", value: impact.approvedOrganizations.toLocaleString("pt-BR") },
  ];
  return (
    <dl className="not-prose grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map((i) => (
        <Card key={i.label} className="p-4">
          <dt className="text-xs text-muted">{i.label}</dt>
          <dd className="mt-1 text-xl font-extrabold text-trust">{i.value}</dd>
        </Card>
      ))}
    </dl>
  );
}
