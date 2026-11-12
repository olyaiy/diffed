import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { logout } from "../actions";
import { buttonQuiet } from "../_components/styles";

export const metadata: Metadata = { title: "Diffed admin", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-8">
      <header className="flex items-center justify-between gap-4 border-b border-line pb-4">
        <div className="flex items-baseline gap-5">
          <Link href="/admin" className="font-display text-[24px] leading-none tracking-tight">
            Admin
          </Link>
          <Link href="/admin" className="text-[13px] text-ink-2 hover:text-ink">
            Skills
          </Link>
        </div>
        <form action={logout}>
          <button type="submit" className={buttonQuiet}>
            Sign out
          </button>
        </form>
      </header>
      <div className="pt-8">{children}</div>
    </div>
  );
}
