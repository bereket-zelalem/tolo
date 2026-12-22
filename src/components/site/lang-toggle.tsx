"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLanguage } from "@/app/actions/customer";
import type { Lang } from "@/lib/i18n";
import { cx } from "@/components/ui";

export function LangToggle({ lang }: { lang: Lang }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const choose = (l: Lang) =>
    start(async () => {
      await setLanguage(l);
      router.refresh();
    });
  return (
    <div className={cx("inline-flex rounded-lg border border-line-strong bg-card p-0.5 text-xs", pending && "opacity-60")} role="group" aria-label="Language">
      {(["en", "am"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => choose(l)}
          aria-pressed={lang === l}
          className={cx("rounded-md px-2 py-1 font-medium", lang === l ? "bg-ink text-white" : "text-ink-2 hover:bg-black/5")}
        >
          {l === "en" ? "EN" : "አማ"}
        </button>
      ))}
    </div>
  );
}
