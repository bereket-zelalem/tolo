import { io } from "next/cache";
import type { Metadata } from "next";
import { Suspense } from "react";
import { SendFlow } from "@/components/site/send-flow";
import { Skeleton } from "@/components/ui";
import { currentCustomer, listPlaces } from "@/lib/customers";
import { listVehicleClasses } from "@/lib/fleet";
import { displayPhone } from "@/lib/format";
import { getDict } from "@/lib/lang";
import { PACKAGE_SIZES, VEHICLE_CLASSES, type PackageSize, type VehicleClass } from "@/lib/types";

export const metadata: Metadata = { title: "Send a package" };

export default function SendPage({ searchParams }: PageProps<"/send">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-8"><Skeleton className="h-[520px]" /></div>}>
      <Send searchParams={searchParams} />
    </Suspense>
  );
}

async function Send({ searchParams }: { searchParams: PageProps<"/send">["searchParams"] }) {
  await io();
  const sp = await searchParams;
  const { lang, t } = await getDict();
  const vehicle = VEHICLE_CLASSES.includes(sp.vehicle as VehicleClass) ? (sp.vehicle as VehicleClass) : undefined;
  const size = PACKAGE_SIZES.includes(sp.size as PackageSize) ? (sp.size as PackageSize) : undefined;
  const customer = await currentCustomer();
  const saved = customer
    ? listPlaces(customer.id).map((p) => ({ name: p.label, context: p.context, lat: p.lat, lng: p.lng, details: p.details, tag: p.tag }))
    : [];
  return (
    <SendFlow
      t={t}
      lang={lang}
      classes={listVehicleClasses({ activeOnly: true })}
      initialVehicle={vehicle}
      initialSize={size}
      saved={saved}
      account={customer ? { name: customer.name, phone: displayPhone(customer.phone) } : null}
    />
  );
}
