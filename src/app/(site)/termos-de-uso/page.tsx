import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = { title: "Termos de uso" };

export default function TermsPage() {
  return (
    <InfoPage title="Termos de uso" draft updatedAt="minuta de dezembro de 2026">
      <h2>1. O serviço</h2>
      <p>
        O {brand.name} é uma plataforma que conecta doadores a pessoas, organizações e protetores verificados, operada por uma
        associação sem fins lucrativos, com tecnologia fornecida por empresa contratada.
      </p>
      <h2>2. Contas</h2>
      <p>
        Você é responsável pela veracidade dos dados informados e pela guarda da sua senha. Contas de equipe exigem
        verificação em duas etapas.
      </p>
      <h2>3. Beneficiários</h2>
      <p>
        Pessoas físicas, organizações e protetores declaram que as informações, imagens e documentos enviados são
        verdadeiros e autorizados (inclusive pela pessoa beneficiada ou por seu responsável legal, quando for o caso), e se comprometem a usar os recursos conforme o orçamento aprovado e a prestar contas com
        comprovantes. A plataforma pode suspender cadastros e campanhas diante de indícios de irregularidade.
      </p>
      <h2>4. Doações</h2>
      <p>
        As doações são voluntárias e regidas pela Política de Doações e pela Política de Reembolsos. O recibo emitido
        não constitui, por si só, comprovante de dedução fiscal.
      </p>
      <h2>5. Conteúdo proibido</h2>
      <p>
        É proibido publicar informações falsas, imagens não autorizadas ou geradas para simular situações reais, dados
        pessoais de terceiros, conteúdo que incentive maus-tratos ou qualquer uso ilícito.
      </p>
      <h2>6. Denúncias</h2>
      <p>Qualquer pessoa pode denunciar uma campanha. As denúncias são analisadas pela equipe.</p>
    </InfoPage>
  );
}
