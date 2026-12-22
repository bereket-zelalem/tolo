"use client";

import { Star } from "lucide-react";
import { useState, useTransition } from "react";
import { customerCancel, submitRating } from "@/app/actions/customer";
import { Button, cx } from "@/components/ui";

export function RatingForm({ code, title, thanks }: { code: string; title: string; thanks: string }) {
  const [value, setValue] = useState(0);
  const [hover, setHover] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (done) return <p className="text-sm font-medium text-brand-ink">{thanks}</p>;
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{title}</p>
      <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            disabled={pending}
            onMouseEnter={() => setHover(n)}
            onClick={() => {
              setValue(n);
              start(async () => {
                const res = await submitRating(code, n);
                if (res.ok) setDone(true);
                else setError(res.error ?? "Could not save rating");
              });
            }}
            className="p-1"
          >
            <Star className={cx("size-7 transition-colors", (hover || value) >= n ? "fill-sun text-sun" : "text-line-strong")} />
          </button>
        ))}
      </div>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

export function CancelOrderButton({ code, label }: { code: string; label: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Button
        variant="danger"
        size="sm"
        disabled={pending}
        onClick={() => {
          if (!confirm("Cancel this delivery?")) return;
          start(async () => {
            const res = await customerCancel(code);
            if (res?.error) setError(res.error);
          });
        }}
      >
        {label}
      </Button>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
