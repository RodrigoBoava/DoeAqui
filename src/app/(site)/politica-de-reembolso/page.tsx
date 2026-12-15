import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = { title: "Política de reembolsos" };

export default function RefundPolicyPage() {
  return (
    <InfoPage title="Política de reembolsos" draft updatedAt="minuta de dezembro de 2026">
      <h2>Quando é possível pedir reembolso</h2>
      <ul>
        <li>Doação em duplicidade ou valor digitado errado.</li>
        <li>Pagamento não reconhecido pelo titular.</li>
        <li>Campanha cancelada por irregularidade, conforme a Política de Doações.</li>
      </ul>
      <h2>Como pedir</h2>
      <p>
        Entre em <Link href="/contato">contato</Link> informando o identificador da doação que aparece no recibo. O pedido é
        analisado pela equipe financeira. O prazo para solicitação será definido após validação jurídica.
      </p>
      <h2>Como é feito</h2>
      <p>
        O estorno é feito pelo mesmo meio de pagamento, total ou parcialmente. Ele só é registrado na prestação de contas
        quando o gateway confirma a devolução.
      </p>
      <h2>Contestação no cartão (chargeback)</h2>
      <p>Contestações feitas diretamente ao banco emissor são registradas na prestação de contas da campanha.</p>
    </InfoPage>
  );
}
