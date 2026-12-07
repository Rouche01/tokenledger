import type { Metadata } from "next";
import { Suspense } from "react";

import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign in · Tokenledger",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen w-full items-center justify-center px-6 py-12">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading sign-in…</p>
        }
      >
        <LoginForm />
      </Suspense>
    </main>
  );
}
