import { io } from "next/cache";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { logoutEverywhere } from "@/app/actions/auth";
import { LoginForm } from "@/components/login-form";
import { Card, Logo, Skeleton } from "@/components/ui";
import { DEMO_ACCOUNTS, DEMO_RIDER_PASSWORD } from "@/lib/seed";

export const metadata: Metadata = { title: "Sign in" };

const showDemo = process.env.NODE_ENV !== "production" || process.env.TOLO_DEMO === "1";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8">
        <Logo />
      </Link>
      <Card className="w-full max-w-sm p-6">
        <h1 className="text-lg font-semibold">Staff & rider sign in</h1>
        <p className="mt-1 mb-5 text-sm text-muted">Riders use their phone number. Ops staff use their work email.</p>
        <Suspense fallback={<Skeleton className="h-48" />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </Card>
      {showDemo && (
        <div className="mt-6 w-full max-w-sm rounded-2xl border border-dashed border-line-strong p-4 text-xs text-ink-2">
          <p className="mb-2 font-medium text-ink">Demo accounts</p>
          <ul className="space-y-1 font-mono">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.login}>{a.login} / {a.password} <span className="font-sans text-muted">({a.role})</span></li>
            ))}
            <li>0911000101 / {DEMO_RIDER_PASSWORD} <span className="font-sans text-muted">(motorbike rider)</span></li>
            <li>0911000116 / {DEMO_RIDER_PASSWORD} <span className="font-sans text-muted">(truck driver)</span></li>
          </ul>
        </div>
      )}
    </div>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  await io();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  return (
    <>
      {sp.error === "inactive" && (
        <div className="mb-4 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          This rider account is deactivated. Contact dispatch.
          <form action={logoutEverywhere}>
            <button className="mt-1 underline">Sign out</button>
          </form>
        </div>
      )}
      <LoginForm next={next} />
    </>
  );
}
