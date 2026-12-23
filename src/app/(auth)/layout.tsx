import Link from "next/link";
import { brand } from "@/config/brand";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main id="conteudo" className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 flex justify-center" aria-label={`${brand.name} — página inicial`}>
          <Logo size="lg" tagline />
        </Link>
        <div className="rounded-2xl border border-line bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">{children}</div>
      </div>
    </main>
  );
}
