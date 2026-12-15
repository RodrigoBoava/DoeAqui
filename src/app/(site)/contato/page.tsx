import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = { title: "Contato" };

export default function ContactPage() {
  const email = brand.contact.email;
  return (
    <InfoPage title="Contato" intro="Fale com a nossa equipe.">
      {email ? (
        <p>
          E-mail: <a href={`mailto:${email}`}>{email}</a>
        </p>
      ) : (
        <p>Os canais oficiais de atendimento serão publicados aqui antes do lançamento.</p>
      )}
      <ul>
        <li>Para denunciar uma campanha, use a página <Link href="/denunciar">Denunciar campanha</Link>.</li>
        <li>Para solicitações sobre seus dados pessoais, use o <Link href="/privacidade/solicitacao">canal do titular (LGPD)</Link>.</li>
        <li>Organizações interessadas: <Link href="/seja-beneficiario">Seja um beneficiário</Link>.</li>
      </ul>
    </InfoPage>
  );
}
