import Image from "next/image";
import Link from "next/link";
import { brand } from "@/config/brand";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main id="conteudo" className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2.5">
          <Image src={brand.logo.src} alt="" width={36} height={36} />
          <span className="text-xl font-bold text-trust">{brand.name}</span>
        </Link>
        <div className="rounded-2xl border border-line bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">{children}</div>
      </div>
    </main>
  );
}
