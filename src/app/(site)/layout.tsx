import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { LangToggle } from "@/components/site/lang-toggle";
import { Logo } from "@/components/ui";
import { currentCustomer } from "@/lib/customers";
import { getDict } from "@/lib/lang";
import { CircleUserRound } from "lucide-react";

async function Header() {
  await io();
  const { lang, t } = await getDict();
  const customer = await currentCustomer();
  return (
    <header className="sticky top-0 z-[1000] border-b border-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <Link href="/" aria-label="Tolo home">
          <Logo />
        </Link>
        <nav className="ml-auto flex items-center gap-1 text-sm">
          <Link href="/send" className="hidden sm:inline-flex rounded-lg px-3 py-1.5 text-ink-2 hover:bg-black/5">
            {t.nav_send}
          </Link>
          <Link href="/track" className="rounded-lg px-3 py-1.5 text-ink-2 hover:bg-black/5">
            {t.nav_track}
          </Link>
          <Link href="/login" className="hidden md:inline-flex rounded-lg px-3 py-1.5 text-ink-2 hover:bg-black/5">
            {t.nav_riders}
          </Link>
          <LangToggle lang={lang} />
          <Link href="/account" className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-card px-3 py-1.5 text-ink hover:border-ink/40">
            <CircleUserRound className="size-4" />
            <span className="hidden sm:inline">{customer ? customer.name.split(" ")[0] || t.nav_account : t.nav_signin}</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}

function HeaderFallback() {
  return (
    <header className="sticky top-0 z-[1000] border-b border-line bg-paper/90">
      <div className="mx-auto flex h-14 max-w-6xl items-center px-4">
        <Logo />
      </div>
    </header>
  );
}

async function Footer() {
  await io();
  const { t } = await getDict();
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Logo className="opacity-80" />
          <span>{t.footer_note}</span>
        </div>
        <div className="flex gap-4">
          <Link href="/track" className="hover:text-ink">{t.nav_track}</Link>
          <Link href="/login" className="hover:text-ink">Staff login</Link>
        </div>
      </div>
    </footer>
  );
}

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense fallback={<HeaderFallback />}>
        <Header />
      </Suspense>
      <main className="flex-1">{children}</main>
      <Suspense>
        <Footer />
      </Suspense>
    </>
  );
}
