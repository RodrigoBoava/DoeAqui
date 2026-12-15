import type { Metadata } from "next";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = { title: "Política de doações" };

export default function DonationPolicyPage() {
  return (
    <InfoPage title="Política de doações" draft updatedAt="minuta de dezembro de 2026">
      <h2>Recebimento</h2>
      <p>
        As doações são recebidas na conta institucional da associação, por meio de gateway de pagamento, e vinculadas à
        campanha escolhida pelo doador. Uma doação só é considerada recebida após a confirmação do pagamento pelo gateway.
      </p>
      <h2>Destinação</h2>
      <p>
        Os recursos são usados conforme o orçamento apresentado na campanha, por pagamento direto de despesas
        comprovadas ou por repasse ao beneficiário após aprovação da equipe financeira. Toda movimentação é registrada no
        livro financeiro e exibida na prestação de contas.
      </p>
      <h2>Taxas</h2>
      <p>As taxas cobradas pelo meio de pagamento são registradas e exibidas na prestação de contas de cada campanha.</p>
      <h2>Valores excedentes ou não utilizados</h2>
      <p>
        Cada campanha informa sua política de excedentes. Na ausência de regra específica, os valores serão destinados a
        outras necessidades da mesma organização beneficiária ou a campanha de mesma causa, com registro público da
        destinação.
      </p>
      <h2>Campanhas suspensas ou canceladas</h2>
      <p>
        Em caso de suspensão por irregularidade, os recursos ficam retidos até a conclusão da apuração. A destinação final
        será definida pela associação e publicada, podendo incluir estorno aos doadores.
      </p>
      <h2>Natureza do recibo</h2>
      <p>
        O recibo identifica a doação, a campanha e a entidade recebedora. Não é comprovante de dedução fiscal salvo
        confirmação expressa de enquadramento legal.
      </p>
    </InfoPage>
  );
}
