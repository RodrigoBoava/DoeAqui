import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = {
  title: "Como ajudamos",
  description: "Pessoas, animais e causas: os tipos de necessidade que as arrecadações podem atender.",
};

export default function HowWeHelpPage() {
  return (
    <InfoPage
      title="Como ajudamos"
      intro="Aqui pede ajuda quem precisa: uma pessoa doente, uma família, alguém que cuida de animais, uma ONG ou a comunidade. Toda arrecadação atende uma necessidade concreta, com orçamento previsto."
    >
      <h2>Saúde e doenças</h2>
      <ul>
        <li><strong>Tratamentos</strong>: consultas, exames, terapias e internações.</li>
        <li><strong>Cirurgias</strong>: procedimentos com orçamento do hospital ou da clínica.</li>
        <li><strong>Remédios e equipamentos</strong>: medicação contínua, cadeira de rodas, aparelhos.</li>
      </ul>
      <h2>Animais</h2>
      <ul>
        <li><strong>Cachorros, gatos e outros animais</strong>: resgate, tratamento veterinário e cirurgias.</li>
        <li><strong>Alimentação, abrigo e castração</strong>: para abrigos, lares temporários e protetores.</li>
        <li><strong>Reabilitação e adoção</strong>: recuperação, socialização e encaminhamento para um lar.</li>
      </ul>
      <h2>Crianças, famílias e comunidade</h2>
      <ul>
        <li><strong>Crianças</strong>: saúde, educação e necessidades básicas.</li>
        <li><strong>Famílias</strong>: alimentação, moradia e contas essenciais em momentos difíceis.</li>
        <li><strong>Educação, idosos, pessoas em situação de rua e meio ambiente</strong>.</li>
        <li><strong>Emergências e desastres</strong>: enchentes, incêndios e acidentes.</li>
        <li><strong>Sonhos e projetos</strong> que transformam vidas.</li>
      </ul>
      <h2>Quem pode pedir ajuda</h2>
      <p>
        Qualquer pessoa com CPF (para si, para alguém da família, para um animal ou uma causa), ONGs, canis,
        protetores independentes e outras instituições. Todos passam pela mesma verificação.{" "}
        <Link href="/criar-arrecadacao">Veja como criar uma arrecadação</Link>.
      </p>
      <p>
        Cada campanha mostra o orçamento planejado e, depois, as despesas efetivamente comprovadas.{" "}
        <Link href="/campanhas">Ver campanhas</Link>.
      </p>
    </InfoPage>
  );
}
