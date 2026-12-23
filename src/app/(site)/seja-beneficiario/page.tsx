import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/layout/info-page";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Seja um beneficiário", description: "Cadastre seu canil, ONG, atuação como protetor independente ou crie uma arrecadação como pessoa física." };

export default function BeneficiaryPage() {
  return (
    <InfoPage title="Seja um beneficiário" intro="Canis, ONGs, protetores independentes e pessoas físicas podem solicitar verificação gratuitamente.">
      <h2>Quem pode se cadastrar</h2>
      <ul>
        <li><strong>Canis e ONGs</strong> com CNPJ ativo.</li>
        <li><strong>Protetores independentes</strong>, mesmo sem CNPJ, com CPF do responsável e comprovação de atuação.</li>
        <li>
          <strong>Qualquer pessoa com CPF</strong>, para pedir ajuda para si, para outra pessoa, um animal ou uma causa.{" "}
          <Link href="/criar-arrecadacao">Veja como criar uma arrecadação</Link>.
        </li>
      </ul>
      <h2>O que você vai precisar</h2>
      <ul>
        <li>Dados da organização ou do responsável, cidade e estado.</li>
        <li>Documentos: cartão CNPJ e estatuto (organizações) ou documento de identificação (protetores).</li>
        <li>Evidências de atuação: redes sociais, fotos reais, parcerias com clínicas, referências.</li>
        <li>Dados bancários para verificação e eventuais repasses.</li>
      </ul>
      <p>
        Documentos e dados pessoais ficam em armazenamento privado. Somente a equipe de análise tem acesso. Nada disso é
        exibido publicamente.
      </p>
      <h2>Como é a análise</h2>
      <p>
        Uma pessoa da equipe revisa o cadastro, pode pedir documentos adicionais e registra a decisão. Depois da
        aprovação, você pode criar campanhas, que também passam por análise antes de serem publicadas.
      </p>
      <h2>Protetores independentes</h2>
      <p>
        Sem CNPJ, pedimos CPF do responsável, uma declaração de atuação e evidências do trabalho (fotos com data,
        notas de clínicas veterinárias, referências de outros protetores ou de ONGs parceiras). As despesas precisam ser
        comprovadas com documentos fiscais sempre que possível.
      </p>
      <div className="not-prose mt-8 flex flex-col gap-3 sm:flex-row">
        <ButtonLink href="/painel/organizacao/nova" size="lg">
          Cadastrar organização
        </ButtonLink>
        <ButtonLink href="/criar-arrecadacao" size="lg" variant="outline">
          Sou pessoa física
        </ButtonLink>
      </div>
    </InfoPage>
  );
}
