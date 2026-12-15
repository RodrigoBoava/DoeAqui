import type { Metadata } from "next";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = { title: "Perguntas frequentes" };

const FAQ: { q: string; a: string }[] = [
  { q: "Como sei que a campanha é verdadeira?", a: "A organização passa por verificação humana de documentos e atuação, e cada campanha é analisada antes de ser publicada. Você pode acompanhar despesas e comprovantes. Se suspeitar de algo, use o botão Denunciar campanha." },
  { q: "Para quem vai o meu dinheiro?", a: "As doações são recebidas na conta institucional da associação e destinadas à campanha escolhida, conforme o orçamento previsto. Despesas e repasses ficam registrados na prestação de contas da campanha." },
  { q: "Quando a minha doação aparece na campanha?", a: "Assim que o meio de pagamento confirma o pagamento ao nosso servidor. No PIX, geralmente em poucos segundos." },
  { q: "Posso doar sem aparecer?", a: "Sim. Por padrão você aparece como Doador anônimo na lista pública. A associação e o meio de pagamento, porém, sabem quem doou, como exige a lei." },
  { q: "Por que pedem meu CPF?", a: "O meio de pagamento exige CPF ou CNPJ do pagador. O documento é enviado ao gateway e não fica armazenado na plataforma." },
  { q: "Recebo recibo? Posso deduzir no Imposto de Renda?", a: "Você recebe um recibo de doação com identificação da doação e da campanha. Esse recibo não é, por si só, comprovante de dedução fiscal; a possibilidade de dedução depende do enquadramento jurídico da associação e ainda está em análise." },
  { q: "E se a campanha arrecadar mais do que a meta?", a: "Cada campanha informa a sua política para valores excedentes ou não utilizados, de acordo com a Política de Doações." },
  { q: "Posso pedir meu dinheiro de volta?", a: "Veja as condições na Política de Reembolsos. Pedidos são analisados pela equipe financeira e, quando aprovados, o estorno é feito pelo mesmo meio de pagamento." },
  { q: "Quanto a plataforma cobra?", a: "As taxas do meio de pagamento aparecem na prestação de contas de cada campanha. Qualquer outra cobrança será informada de forma clara antes da doação." },
];

export default function FaqPage() {
  return (
    <InfoPage title="Perguntas frequentes">
      <div className="not-prose divide-y divide-line rounded-2xl border border-line bg-white">
        {FAQ.map((item) => (
          <details key={item.q} className="group p-5">
            <summary className="cursor-pointer list-none font-semibold text-trust marker:hidden">
              <span className="flex items-center justify-between gap-4">
                {item.q}
                <span aria-hidden className="text-hope transition-transform group-open:rotate-45">+</span>
              </span>
            </summary>
            <p className="mt-3 text-sm text-graphite/90">{item.a}</p>
          </details>
        ))}
      </div>
    </InfoPage>
  );
}
