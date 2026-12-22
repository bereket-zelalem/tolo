import { io } from "next/cache";
import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { findOrder } from "@/app/actions/customer";
import { Button, Card, Input, Skeleton } from "@/components/ui";
import { getDict } from "@/lib/lang";

export const metadata: Metadata = { title: "Track a delivery" };

export default function TrackLookupPage({ searchParams }: PageProps<"/track">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-16"><Skeleton className="h-60" /></div>}>
      <Lookup searchParams={searchParams} />
    </Suspense>
  );
}

async function Lookup({ searchParams }: { searchParams: PageProps<"/track">["searchParams"] }) {
  await io();
  const { t } = await getDict();
  const { missing } = await searchParams;
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="overflow-hidden p-0">
        <div className="grid h-40 place-items-center bg-gradient-to-br from-brand-soft to-[#cfe8dc]">
          <Image src="/art/parcel.webp" alt="" width={638} height={720} className="h-32 w-auto drop-shadow-lg" priority />
        </div>
        <div className="p-6">
        <h1 className="text-xl font-semibold">{t.track_title}</h1>
        <form action={findOrder} className="mt-5 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{t.track_code}</span>
            <Input name="code" required defaultValue={typeof missing === "string" ? missing : ""} placeholder={t.track_code_ph} autoCapitalize="characters" className="font-mono uppercase" />
          </label>
          {missing && <p className="text-sm text-danger">{t.track_not_found}</p>}
          <Button type="submit" size="lg" className="w-full">
            {t.track_find}
          </Button>
        </form>
        </div>
      </Card>
    </div>
  );
}
