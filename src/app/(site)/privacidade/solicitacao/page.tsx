import type { Metadata } from "next";
import { InfoPage } from "@/components/layout/info-page";
import { PrivacyRequestForm } from "../../denunciar/forms";

export const metadata: Metadata = { title: "Seus dados (LGPD)", robots: { index: false } };

export default function PrivacyRequestPage() {
  return (
    <InfoPage title="Seus dados pessoais" intro="Exerça seus direitos de titular previstos na LGPD.">
      <PrivacyRequestForm />
    </InfoPage>
  );
}
