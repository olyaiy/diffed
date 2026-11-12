import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · Diffed admin", robots: { index: false } };

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <main className="mx-auto max-w-[360px] px-4 py-20">
      <h1 className="font-display text-[32px] leading-none tracking-tight">Admin</h1>
      <p className="mt-2 text-ink-2">Sign in to manage skills and their designs.</p>
      <LoginForm />
    </main>
  );
}
