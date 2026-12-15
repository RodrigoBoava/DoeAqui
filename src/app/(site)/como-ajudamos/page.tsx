import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = { title: "Como ajudamos", description: "Os tipos de necessidade que as campanhas podem atender." };

export default function HowWeHelpPage() {
  return (
    <InfoPage title="Como ajudamos" intro="As campanhas atendem necessidades concretas e com orçamento previsto.">
      <ul>
        <li><strong>Resgate de animais</strong>: transporte, primeiros cuidados e acolhimento.</li>
        <li><strong>Tratamentos veterinários</strong>: consultas, exames e internações.</li>
        <li><strong>Cirurgias</strong>: procedimentos com orçamento da clínica responsável.</li>
        <li><strong>Medicamentos</strong>: tratamentos contínuos ou emergenciais.</li>
        <li><strong>Alimentação</strong>: ração e suplementos para abrigos e lares temporários.</li>
        <li><strong>Abrigos</strong>: construção, reforma e manutenção de espaços.</li>
        <li><strong>Castração</strong>: mutirões e procedimentos individuais.</li>
        <li><strong>Reabilitação e adoção</strong>: recuperação, socialização e encaminhamento para lares.</li>
      </ul>
      <p>
        Cada campanha mostra o orçamento planejado e, depois, as despesas efetivamente comprovadas.{" "}
        <Link href="/campanhas">Ver campanhas</Link>.
      </p>
    </InfoPage>
  );
}
