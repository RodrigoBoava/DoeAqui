import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = { title: "Como funciona", description: "Do cadastro de quem pede ajuda à prestação de contas: veja cada etapa." };

export default function HowItWorksPage() {
  return (
    <InfoPage title="Como funciona" intro="Cada etapa foi pensada para que você saiba exatamente para onde vai o seu dinheiro.">
      <h2>1. Quem pede ajuda se cadastra e é verificado</h2>
      <p>
        Pessoas físicas (com CPF), ONGs, canis, protetores independentes e outras instituições enviam documentos,
        comprovantes da necessidade e dados bancários. Uma pessoa da nossa
        equipe analisa tudo. Ninguém é aprovado automaticamente só por enviar arquivos. A verificação é revalidada
        periodicamente e pode ser suspensa a qualquer momento.
      </p>
      <h2>2. A campanha passa por análise antes de ir ao ar</h2>
      <p>
        Quem pede descreve a necessidade, a meta, o prazo e o orçamento previsto (por exemplo: tratamento médico,
        cirurgia veterinária, remédios, reconstrução da casa). A equipe confere e só então publica, ou pede ajustes.
      </p>
      <h2>3. Você doa com segurança</h2>
      <p>
        O pagamento é feito por PIX (e, em breve, cartão) por meio de um gateway de pagamento. O valor só aparece como
        arrecadado depois que o gateway confirma o pagamento ao nosso servidor. Você recebe um recibo de doação.
      </p>
      <h2>4. O dinheiro é destinado e comprovado</h2>
      <p>
        As doações são recebidas na conta da associação. As despesas da campanha só entram na prestação de contas
        depois que o comprovante é conferido pela equipe financeira. Repasses ao beneficiário exigem aprovação de uma
        pessoa diferente de quem pediu.
      </p>
      <h2>5. Tudo fica registrado</h2>
      <p>
        Cada doação, taxa, estorno, despesa e repasse é um lançamento individual no livro financeiro. Lançamentos não
        podem ser apagados nem editados: correções são novos lançamentos, com justificativa. Veja a{" "}
        <Link href="/transparencia">transparência financeira</Link>.
      </p>
    </InfoPage>
  );
}
