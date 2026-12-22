import Link from "next/link";
import { buttonClass, Logo } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <Logo />
      <h1 className="text-2xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="max-w-sm text-sm text-muted">If you followed a tracking link, check the order code in your SMS.</p>
      <div className="flex gap-2">
        <Link href="/" className={buttonClass("primary")}>Home</Link>
        <Link href="/track" className={buttonClass("secondary")}>Track an order</Link>
      </div>
    </div>
  );
}
