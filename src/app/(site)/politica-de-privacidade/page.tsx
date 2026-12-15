import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = { title: "Política de privacidade" };

export default function PrivacyPage() {
  return (
    <InfoPage title="Política de privacidade" draft updatedAt="minuta de dezembro de 2026">
      <p>
        Esta política explica como o {brand.name} trata dados pessoais, em conformidade com a Lei Geral de Proteção de
        Dados (Lei nº 13.709/2018). A identificação do controlador e do encarregado (DPO) será incluída após a
        formalização jurídica da associação.
      </p>
      <h2>Quais dados coletamos</h2>
      <ul>
        <li><strong>Doadores:</strong> nome, e-mail, valor, campanha, data e status do pagamento. O CPF/CNPJ é repassado ao meio de pagamento e não é armazenado na plataforma.</li>
        <li><strong>Beneficiários:</strong> dados da organização ou do responsável, documentos comprobatórios, endereço para análise e dados bancários.</li>
        <li><strong>Navegação:</strong> registros técnicos necessários à segurança, sem armazenar o endereço IP em claro em nossos registros de aplicação.</li>
      </ul>
      <h2>Para que usamos</h2>
      <ul>
        <li>Processar doações, emitir recibos e cumprir obrigações legais e contábeis.</li>
        <li>Verificar beneficiários e prevenir fraudes.</li>
        <li>Prestar contas publicamente, sem expor dados pessoais.</li>
        <li>Enviar comunicações, somente com o seu consentimento.</li>
      </ul>
      <h2>Com quem compartilhamos</h2>
      <p>
        Com o meio de pagamento (para processar a doação), com provedores de infraestrutura (hospedagem e banco de dados)
        e com autoridades, quando exigido por lei. Não vendemos dados pessoais.
      </p>
      <h2>O que é público</h2>
      <p>
        Apenas informações das campanhas, o nome público da organização, totais financeiros e, se você autorizar, seu nome
        na lista de apoiadores. Documentos, CPF, endereços e dados bancários nunca são públicos.
      </p>
      <h2>Seus direitos</h2>
      <p>
        Você pode solicitar acesso, correção, portabilidade, eliminação e revogação de consentimento pelo{" "}
        <Link href="/privacidade/solicitacao">canal do titular</Link>. Alguns dados precisam ser mantidos pelo prazo exigido
        pela legislação contábil e fiscal, mesmo após pedido de exclusão.
      </p>
      <h2>Segurança e retenção</h2>
      <p>
        Usamos controle de acesso por função, verificação em duas etapas para a equipe, armazenamento privado de documentos
        e registro de auditoria. Os prazos de retenção por categoria de dado estão descritos em docs/LGPD.md e serão
        publicados aqui após validação jurídica.
      </p>
    </InfoPage>
  );
}
