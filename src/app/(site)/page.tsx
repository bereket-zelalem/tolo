import { io } from "next/cache";
import { ArrowRight, BadgeCheck, MapPin, MessageSquareText, ShieldCheck, Wallet } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { buttonClass, Card, Skeleton, VehicleIcon } from "@/components/ui";
import { listVehicleClasses } from "@/lib/fleet";
import { formatBirr, formatMinutes } from "@/lib/format";
import { AREAS, roadDistanceKm } from "@/lib/geo";
import { getDict } from "@/lib/lang";
import { quote } from "@/lib/pricing";

export default function HomePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-16"><Skeleton className="h-96" /></div>}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await io();
  const { lang, t } = await getDict();
  const classes = listVehicleClasses({ activeOnly: true });
  const from = AREAS.find((a) => a.id === "bole")!;
  const to = AREAS.find((a) => a.id === "piassa")!;
  const km = roadDistanceKm(from.lat, from.lng, to.lat, to.lng);
  const sample = classes.map((vc) => ({ vc, q: quote({ vehicle: vc, distanceKm: km, helpers: vc.id === "truck" ? 2 : 0, floorsPickup: 0, floorsDropoff: 0 }) }));

  return (
    <>
      <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-10 md:grid-cols-[1.1fr_1fr] md:pt-20">
        <div className="flex flex-col justify-center">
          <p className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand-ink">
            <MapPin className="size-3.5" /> {t.hero_kicker}
          </p>
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-ink sm:text-5xl">{t.hero_title}</h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink-2">{t.hero_body}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/send" className={buttonClass("primary", "lg")}>
              {t.hero_cta} <ArrowRight className="size-4" />
            </Link>
            <Link href="/track" className={buttonClass("secondary", "lg")}>
              {t.hero_track}
            </Link>
          </div>
        </div>

        <Card className="overflow-hidden shadow-[0_24px_60px_-30px_rgba(20,22,26,0.35)]">
          <div className="border-b border-line px-5 py-4">
            <div className="flex items-center gap-3 text-sm">
              <span className="size-2.5 rounded-full bg-brand" />
              <span className="font-medium">{lang === "am" ? from.am : from.en}</span>
            </div>
            <div className="ml-[4.5px] h-4 border-l border-dashed border-line-strong" />
            <div className="flex items-center gap-3 text-sm">
              <span className="size-2.5 rounded-sm bg-ink" />
              <span className="font-medium">{lang === "am" ? to.am : to.en}</span>
              <span className="ml-auto text-muted tabular">{km.toFixed(1)} km</span>
            </div>
          </div>
          <ul className="divide-y divide-line">
            {sample.map(({ vc, q }) => (
              <li key={vc.id}>
                <Link href={`/send?vehicle=${vc.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-paper">
                  <span className="grid size-10 place-items-center rounded-xl bg-paper text-ink">
                    <VehicleIcon cls={vc.id} className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{vc.name}</span>
                    <span className="block text-xs text-muted">
                      {lang === "am" ? "እስከ" : "Up to"} {vc.maxWeightKg.toLocaleString()} kg · ~{formatMinutes(q.etaMinutes)}
                    </span>
                  </span>
                  <span className="text-sm font-semibold tabular">{formatBirr(q.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="border-t border-line bg-paper/60 px-5 py-2.5 text-xs text-muted">
            {lang === "am" ? "የናሙና ዋጋ። ትክክለኛው ዋጋ በመንገድዎ ይሰላል።" : "Sample prices. Your exact price is calculated from your route."}
          </p>
        </Card>
      </section>

      <section className="border-y border-line bg-card">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-6 text-sm md:grid-cols-4">
          {[
            [Wallet, t.trust_1],
            [MessageSquareText, t.trust_2],
            [ShieldCheck, t.trust_3],
            [BadgeCheck, t.trust_4],
          ].map(([Icon, label], i) => {
            const I = Icon as typeof Wallet;
            return (
              <div key={i} className="flex items-center gap-3 text-ink-2">
                <I className="size-5 shrink-0 text-brand" />
                {label as string}
              </div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-2xl font-semibold tracking-tight">{t.how_title}</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            [t.how_1_t, t.how_1_b],
            [t.how_2_t, t.how_2_b],
            [t.how_3_t, t.how_3_b],
          ].map(([title, body], i) => (
            <Card key={i} className="p-6">
              <span className="grid size-8 place-items-center rounded-full bg-ink text-sm font-semibold text-white">{i + 1}</span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{body}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <h2 className="text-2xl font-semibold tracking-tight">{t.fleet_title}</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {classes.map((vc) => (
            <Card key={vc.id} className="flex flex-col p-6">
              <VehicleIcon cls={vc.id} className="size-7 text-brand" strokeWidth={1.6} />
              <h3 className="mt-4 font-semibold">{vc.name}</h3>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-ink-2">{vc.description}</p>
              <dl className="mt-5 grid grid-cols-2 gap-2 border-t border-line pt-4 text-xs">
                <div>
                  <dt className="text-muted">{lang === "am" ? "ከ" : "From"}</dt>
                  <dd className="font-semibold tabular">{formatBirr(vc.minFare)}</dd>
                </div>
                <div>
                  <dt className="text-muted">{lang === "am" ? "ከፍተኛ ክብደት" : "Max load"}</dt>
                  <dd className="font-semibold tabular">{vc.maxWeightKg.toLocaleString()} kg</dd>
                </div>
              </dl>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-ink px-8 py-12 text-white md:px-12">
          <div className="relative z-10 max-w-xl">
            <h2 className="text-3xl font-semibold tracking-tight">{t.moving_title}</h2>
            <p className="mt-3 text-white/75 leading-relaxed">{t.moving_body}</p>
            <Link href="/send?vehicle=truck&size=household" className={buttonClass("primary", "lg") + " mt-6 bg-sun text-ink hover:bg-sun/90"}>
              {t.moving_cta} <ArrowRight className="size-4" />
            </Link>
          </div>
          <VehicleIcon cls="truck" className="absolute -bottom-6 -right-4 size-64 text-white/[0.06]" strokeWidth={1} />
        </div>
      </section>
    </>
  );
}
