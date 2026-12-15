import type { Metadata } from "next";
import { ResetRequestForm } from "../auth-forms";

export const metadata: Metadata = { title: "Recuperar senha", robots: { index: false } };

export default function ResetPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Recuperar senha</h1>
      <p className="mt-1 text-sm text-muted">Enviaremos um link para você criar uma nova senha.</p>
      <div className="mt-6">
        <ResetRequestForm />
      </div>
    </>
  );
}
