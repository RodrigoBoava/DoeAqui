import Link from "next/link";
import { UserRound } from "lucide-react";
import { getSessionUser, isStaff } from "@/server/auth";

export async function UserMenu() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <Link
        href="/entrar"
        className="inline-flex h-11 items-center rounded-full px-3.5 text-sm font-semibold text-trust hover:bg-hope-50"
      >
        Entrar
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-1">
      {isStaff(user) && (
        <Link href="/admin" className="hidden rounded-full px-3 py-2 text-sm font-semibold text-trust hover:bg-hope-50 md:inline">
          Admin
        </Link>
      )}
      <Link
        href="/minha-conta"
        className="inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-trust hover:bg-hope-50"
      >
        <UserRound className="size-4" aria-hidden />
        {/* Só o ícone onde o espaço é curto: celular e notebook estreito (menu completo + botões). */}
        <span className={`whitespace-nowrap sr-only sm:not-sr-only lg:sr-only ${isStaff(user) ? "2xl:not-sr-only" : "xl:not-sr-only"}`}>Minha conta</span>
      </Link>
    </div>
  );
}
