import { io } from "next/cache";
import { ArrowRight, BadgeCheck, Check, CircleCheck, MapPin, MessageSquareText, Navigation, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { buttonClass, cx, Skeleton } from "@/components/ui";
import { publicStats } from "@/lib/analytics";
import { listVehicleClasses } from "@/lib/fleet";
import { formatBirr, formatMinutes } from "@/lib/format";
import { AREAS, roadDistanceKm } from "@/lib/geo";
import { getDict } from "@/lib/lang";
import { quote } from "@/lib/pricing";
import type { VehicleClass } from "@/lib/types";

const ART: Record<VehicleClass, { src: string; w: number; h: number }> = {
  bicycle: { src: "/art/rider-bicycle.webp", w: 494, h: 720 },
  motorbike: { src: "/art/rider-motorbike.webp", w: 566, h: 720 },
  car: { src: "/art/driver-van.webp", w: 720, h: 574 },
  truck: { src: "/art/movers-truck.webp", w: 720, h: 550 },
};
const CARD_TINT: Record<VehicleClass, string> = {
  bicycle: "from-[#eef6f1] to-[#dceee4]",
  motorbike: "from-[#fdf6e3] to-[#f8e7b9]",
  car: "from-[#eef2f7] to-[#dde5ef]",
  truck: "from-[#f1efe9] to-[#e4dfd3]",
};

export default function HomePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-16"><Skeleton className="h-[560px] rounded-[2rem]" /></div>}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await io();
  const { lang, t } = await getDict();
  const classes = listVehicleClasses({ activeOnly: true });
  const stats = publicStats();
  const from = AREAS.find((a) => a.id === "bole")!;
  const to = AREAS.find((a) => a.id === "piassa")!;
  const km = roadDistanceKm(from.lat, from.lng, to.lat, to.lng);
  const sample = new Map(classes.map((vc) => [vc.id, quote({ vehicle: vc, distanceKm: km, helpers: vc.id === "truck" ? 2 : 0, floorsPickup: 0, floorsDropoff: 0 })]));

  return (
    <>
      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pt-6 md:pt-10">
        <div className="relative overflow-hidden rounded-[2rem] bg-brand text-white">
          <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_85%_20%,rgba(242,176,30,.28),transparent_60%),radial-gradient(60%_80%_at_0%_100%,rgba(0,0,0,.22),transparent_60%)]" />
          <div className="relative grid gap-6 px-6 pb-0 pt-10 md:grid-cols-[1.05fr_1fr] md:px-12 md:pt-14">
            <div className="pb-10 md:pb-14">
              <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-xs font-medium ring-1 ring-white/20">
                <MapPin className="size-3.5 text-sun" /> {t.hero_kicker}
              </p>
              <h1 className="mt-5 text-[40px] font-semibold leading-[1.05] tracking-tight sm:text-[54px]">{t.hero_title}</h1>
              <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-white/80">{t.hero_body}</p>

              {/* Quick start: goes straight into the map picker */}
              <div className="mt-8 max-w-lg rounded-2xl bg-card p-2 text-ink shadow-[0_20px_50px_-20px_rgba(0,0,0,.45)]">
                <Link href="/send" className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-paper">
                  <span className="grid size-6 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">A</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium uppercase tracking-wide text-muted">{t.home_from}</span>
                    <span className="block truncate text-[15px] text-muted">{t.home_from_ph}</span>
                  </span>
                  <Navigation className="size-4 text-brand" />
                </Link>
                <div className="mx-3 border-t border-line" />
                <Link href="/send" className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-paper">
                  <span className="grid size-6 place-items-center rounded-md bg-ink text-[11px] font-bold text-white">B</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium uppercase tracking-wide text-muted">{t.home_to}</span>
                    <span className="block truncate text-[15px] text-muted">{t.home_to_ph}</span>
                  </span>
                </Link>
                <Link href="/send" className={cx(buttonClass("primary", "lg"), "mt-1 w-full")}>
                  {t.home_see_prices} <ArrowRight className="size-4" />
                </Link>
              </div>
              <Link href="/track" className="mt-4 inline-flex items-center gap-1.5 text-sm text-white/80 hover:text-white">
                {t.hero_track} <ArrowRight className="size-3.5" />
              </Link>
            </div>

            <div className="relative min-h-[300px] md:min-h-0">
              <Image src="/art/city.webp" alt="" width={720} height={612} priority className="absolute bottom-0 right-[-6%] w-[118%] max-w-none opacity-95 md:right-[-12%] md:w-[125%]" />
              <Image src="/art/rider-motorbike.webp" alt="Tolo rider on a motorbike" width={566} height={720} priority className="absolute bottom-0 left-[4%] w-[44%] drop-shadow-[0_24px_24px_rgba(0,0,0,.35)] md:left-[4%] md:w-[50%]" />
              <div className="absolute right-2 top-2 flex items-center gap-2.5 rounded-2xl bg-card px-3.5 py-2.5 text-ink shadow-xl md:right-6 md:top-6">
                <span className="relative grid size-8 place-items-center rounded-full bg-brand-soft text-brand">
                  <span className="absolute inset-0 animate-ping rounded-full bg-brand/20" />
                  <Navigation className="size-4" />
                </span>
                <span className="text-sm font-medium">{t.float_rider}</span>
              </div>
              <div className="absolute bottom-6 right-2 hidden items-center gap-2.5 rounded-2xl bg-card px-3.5 py-2.5 text-ink shadow-xl sm:flex md:right-4">
                <CircleCheck className="size-5 text-brand" />
                <span className="text-sm font-medium">{t.float_delivered}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live numbers */}
      <section className="mx-auto max-w-6xl px-4 py-8">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
          {[
            [stats.delivered.toLocaleString(), t.stat_delivered],
            [String(stats.online), t.stat_online],
            [stats.medianMinutes ? formatMinutes(stats.medianMinutes) : "—", t.stat_time],
            [String(AREAS.length), t.stat_areas],
          ].map(([value, label]) => (
            <div key={label} className="bg-card px-5 py-5">
              <p className="text-2xl font-semibold tabular tracking-tight">{value}</p>
              <p className="mt-1 text-sm text-muted">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Fleet */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">{t.fleet_title}</h2>
            <p className="mt-2 text-muted">{t.fleet_sub}</p>
          </div>
          <p className="text-sm text-muted">
            {lang === "am" ? from.am : from.en} → {lang === "am" ? to.am : to.en} · {km.toFixed(1)} km
          </p>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {classes.map((vc) => {
            const art = ART[vc.id];
            const q = sample.get(vc.id)!;
            return (
              <Link
                key={vc.id}
                href={`/send?vehicle=${vc.id}${vc.id === "truck" ? "&size=household" : ""}`}
                className="group flex flex-col overflow-hidden rounded-3xl border border-line bg-card transition hover:-translate-y-0.5 hover:shadow-[0_24px_50px_-30px_rgba(0,0,0,.35)]"
              >
                <div className={cx("relative grid h-48 place-items-center bg-gradient-to-br", CARD_TINT[vc.id])}>
                  <Image src={art.src} alt={vc.name} width={art.w} height={art.h} className="h-40 w-auto object-contain transition group-hover:scale-[1.04]" />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-semibold">{vc.name}</h3>
                    <span className="text-xs text-muted">~{formatMinutes(q.etaMinutes)}</span>
                  </div>
                  <p className="mt-1 flex-1 text-sm leading-relaxed text-ink-2">{vc.description}</p>
                  <div className="mt-4 flex items-end justify-between border-t border-line pt-4">
                    <div>
                      <p className="text-xs text-muted">{t.fleet_max} {vc.maxWeightKg.toLocaleString()} kg</p>
                      <p className="text-lg font-semibold tabular">{formatBirr(q.total)}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-white transition group-hover:bg-brand">
                      {t.fleet_book} <ArrowRight className="size-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid items-center gap-10 rounded-[2rem] bg-card p-6 ring-1 ring-line md:grid-cols-[1fr_1.2fr] md:p-12">
          <div className="relative mx-auto grid h-72 w-full max-w-sm place-items-center overflow-hidden md:h-96">
            <div className="absolute inset-6 rounded-full bg-sun-soft" />
            <Image src="/art/customer.webp" alt="" width={313} height={720} className="relative h-64 w-auto md:h-80" />
            <Image src="/art/parcel.webp" alt="" width={638} height={720} className="absolute bottom-2 right-4 w-24 drop-shadow-lg md:w-28" />
          </div>
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">{t.how_title}</h2>
            <ol className="mt-8 space-y-6">
              {[
                [t.how_1_t, t.how_1_b],
                [t.how_2_t, t.how_2_b],
                [t.how_3_t, t.how_3_b],
              ].map(([title, body], i) => (
                <li key={i} className="flex gap-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-white">{i + 1}</span>
                  <div>
                    <h3 className="font-semibold">{title}</h3>
                    <p className="mt-1 text-[15px] leading-relaxed text-ink-2">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto max-w-6xl px-4 py-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            [Wallet, t.trust_1],
            [MessageSquareText, t.trust_2],
            [ShieldCheck, t.trust_3],
            [BadgeCheck, t.trust_4],
          ].map(([Icon, label], i) => {
            const I = Icon as typeof Wallet;
            return (
              <div key={i} className="flex items-center gap-3 rounded-2xl bg-card px-4 py-4 text-sm text-ink-2 ring-1 ring-line">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                  <I className="size-4" />
                </span>
                {label as string}
              </div>
            );
          })}
        </div>
      </section>

      {/* Moving */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="relative grid overflow-hidden rounded-[2rem] bg-ink text-white md:grid-cols-2">
          <div className="absolute inset-0 bg-[radial-gradient(70%_70%_at_100%_100%,rgba(13,110,79,.55),transparent_60%)]" />
          <div className="relative z-10 p-8 md:p-12">
            <span className="inline-block rounded-full bg-sun px-3 py-1 text-xs font-semibold text-ink">{lang === "am" ? "የቤት እቃ ማጓጓዝ" : "House moves"}</span>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight md:text-4xl">{t.moving_title}</h2>
            <p className="mt-3 max-w-md leading-relaxed text-white/75">{t.moving_body}</p>
            <ul className="mt-6 space-y-2 text-sm text-white/85">
              {(lang === "am"
                ? ["ከ1 እስከ 4 ጫኝ ሰራተኞች", "የፎቅ ዋጋ አስቀድሞ ይታወቃል", "ለተወሰነ ቀንና ሰዓት ያስይዙ"]
                : ["Crew of 1–4 loaders", "Stairs priced upfront, per floor", "Book for a set day and time"]
              ).map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <Check className="size-4 text-sun" /> {x}
                </li>
              ))}
            </ul>
            <Link href="/send?vehicle=truck&size=household" className={cx(buttonClass("primary", "lg"), "mt-8 bg-sun text-ink hover:bg-sun/90")}>
              {t.moving_cta} <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="relative min-h-[260px]">
            <Image src="/art/movers-truck.webp" alt="Movers carrying a sofa to a Tolo truck" width={720} height={550} className="absolute bottom-0 right-0 w-[105%] max-w-none drop-shadow-[0_30px_30px_rgba(0,0,0,.4)] md:bottom-6 md:right-[-4%]" />
          </div>
        </div>
      </section>

      {/* Dispatch */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid items-center gap-10 md:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">{t.ops_title}</h2>
            <p className="mt-3 leading-relaxed text-ink-2">{t.ops_body}</p>
            <ul className="mt-6 space-y-3">
              {[t.ops_point_1, t.ops_point_2, t.ops_point_3].map((x) => (
                <li key={x} className="flex items-center gap-3 text-[15px]">
                  <span className="grid size-6 place-items-center rounded-full bg-brand text-white">
                    <Check className="size-3.5" />
                  </span>
                  {x}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative grid place-items-center rounded-[2rem] bg-gradient-to-br from-brand-soft to-[#cfe8dc] p-6">
            <Image src="/art/dispatcher.webp" alt="Tolo dispatcher at work" width={720} height={716} className="w-full max-w-md" />
          </div>
        </div>
      </section>

      {/* Riders + app */}
      <section className="mx-auto max-w-6xl px-4 pb-20 pt-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="relative overflow-hidden rounded-[2rem] bg-sun-soft p-8 ring-1 ring-[#f3dfa6]">
            <div className="relative z-10 max-w-[60%]">
              <h2 className="text-2xl font-semibold tracking-tight">{t.rider_title}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t.rider_body}</p>
              <Link href="/login?next=/rider" className={cx(buttonClass("primary"), "mt-6")}>
                {t.rider_cta} <ArrowRight className="size-4" />
              </Link>
            </div>
            <Image src="/art/rider-bicycle.webp" alt="" width={494} height={720} className="absolute -bottom-4 right-2 h-[110%] w-auto" />
          </div>
          <div className="relative overflow-hidden rounded-[2rem] bg-brand p-8 text-white">
            <div className="relative z-10 max-w-[62%]">
              <h2 className="text-2xl font-semibold tracking-tight">{t.app_title}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-white/80">{t.app_body}</p>
              <span className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white/12 px-4 py-2.5 text-sm ring-1 ring-white/20">
                <Smartphone className="size-4" /> Android
              </span>
            </div>
            <Image src="/art/parcel.webp" alt="" width={638} height={720} className="absolute -bottom-6 right-4 w-44 rotate-6 drop-shadow-2xl" />
          </div>
        </div>
      </section>
    </>
  );
}
