import Link from "next/link";
import { UserRound } from "lucide-react";
import { getSessionUser, isStaff } from "@/server/auth";

export async function UserMenu() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <Link
        href="/entrar"
        className="inline-flex h-9 items-center rounded-full px-3.5 text-sm font-semibold text-trust hover:bg-hope-50"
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
        className="inline-flex h-9 items-center gap-2 rounded-full px-3 text-sm font-semibold text-trust hover:bg-hope-50"
      >
        <UserRound className="size-4" aria-hidden />
        <span className="hidden sm:inline">Minha conta</span>
        <span className="sr-only sm:hidden">Minha conta</span>
      </Link>
    </div>
  );
}
