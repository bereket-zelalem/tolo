"use client";

import { ArrowLeft, MessageSquareText, Phone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { requestCodeAction, saveNameAction, verifyCodeAction } from "@/app/actions/account";
import { Button, Field, Input } from "@/components/ui";
import { displayPhone } from "@/lib/format";

export function AccountSignIn({ next = "/account" }: { next?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code" | "name">("phone");
  const [phone, setPhone] = useState("");
  const [normalized, setNormalized] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [demoCode, setDemoCode] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const sendCode = () =>
    start(async () => {
      setError(null);
      const res = await requestCodeAction(phone);
      if (!res.ok) return setError(res.error);
      setNormalized(res.phone);
      setDemoCode(res.demoCode);
      setStep("code");
    });

  const verify = (value = code) =>
    start(async () => {
      setError(null);
      const res = await verifyCodeAction(normalized, value);
      if (!res.ok) return setError(res.error);
      if (res.needsName) setStep("name");
      else router.replace(next);
    });

  const saveName = () =>
    start(async () => {
      const res = await saveNameAction(name);
      if (!res.ok) return setError(res.error);
      router.replace(next);
    });

  return (
    <div>
      {step === "phone" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendCode();
          }}
          className="space-y-4"
        >
          <Field label="Mobile number" hint="We'll text you a 4-digit code. No password needed.">
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="09xx xx xx xx" className="pl-9" autoFocus required />
            </div>
          </Field>
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button size="lg" className="w-full" disabled={pending}>
            {pending ? "Sending…" : "Send code"}
          </Button>
        </form>
      )}

      {step === "code" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            verify();
          }}
          className="space-y-4"
        >
          <button type="button" onClick={() => setStep("phone")} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
            <ArrowLeft className="size-4" /> {displayPhone(normalized)}
          </button>
          <Field label="Code from SMS">
            <Input
              value={code}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 4);
                setCode(v);
                if (v.length === 4) verify(v);
              }}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="• • • •"
              className="text-center font-mono text-2xl tracking-[.6em]"
              autoFocus
            />
          </Field>
          {demoCode && (
            <p className="flex items-center gap-2 rounded-xl bg-sun-soft px-3 py-2 text-sm text-ink-2">
              <MessageSquareText className="size-4 shrink-0" /> Demo mode: your code is <b className="font-mono">{demoCode}</b> (also in the SMS log).
            </p>
          )}
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button size="lg" className="w-full" disabled={pending || code.length < 4}>
            {pending ? "Checking…" : "Sign in"}
          </Button>
          <button type="button" onClick={sendCode} disabled={pending} className="w-full text-center text-sm text-brand hover:underline">
            Send a new code
          </button>
        </form>
      )}

      {step === "name" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
          className="space-y-4"
        >
          <Field label="What should riders call you?">
            <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Full name" autoFocus required />
          </Field>
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button size="lg" className="w-full" disabled={pending}>
            Continue
          </Button>
        </form>
      )}
    </div>
  );
}
