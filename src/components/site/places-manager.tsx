"use client";

import { Briefcase, Home, LoaderCircle, LocateFixed, MapPin, Plus, Search, Star, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { deletePlaceAction, savePlaceAction } from "@/app/actions/account";
import { Button, Card, cx, Input } from "@/components/ui";
import type { CustomerPlace } from "@/lib/customers";
import { inServiceArea } from "@/lib/geo";

interface Suggestion {
  id: string;
  name: string;
  context: string;
  lat: number;
  lng: number;
}

const TAGS = [
  { id: "home", label: "Home", icon: Home },
  { id: "work", label: "Work", icon: Briefcase },
];

export function placeIcon(tag: string) {
  return tag === "home" ? Home : tag === "work" ? Briefcase : Star;
}

export function PlacesManager({ places }: { places: CustomerPlace[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [pending, start] = useTransition();

  return (
    <div className="space-y-3">
      {places.length === 0 && !adding && (
        <Card className="grid place-items-center gap-2 px-6 py-10 text-center">
          <MapPin className="size-7 text-brand" strokeWidth={1.6} />
          <p className="font-medium">No saved places yet</p>
          <p className="max-w-xs text-sm text-muted">Save home, work or your shop once, and pick them in one tap when you book.</p>
        </Card>
      )}
      {places.map((p) => {
        const Icon = placeIcon(p.tag);
        return (
          <Card key={p.id} className="flex items-center gap-3 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
              <Icon className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium capitalize">{p.tag}</p>
              <p className="truncate text-sm text-muted">
                {p.label}
                {p.details && ` · ${p.details}`}
              </p>
            </div>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await deletePlaceAction(p.id);
                  router.refresh();
                })
              }
              className="grid size-9 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
              aria-label={`Remove ${p.tag}`}
            >
              <Trash2 className="size-4" />
            </button>
          </Card>
        );
      })}
      {adding ? (
        <AddPlace
          onDone={() => {
            setAdding(false);
            router.refresh();
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <Button variant="secondary" onClick={() => setAdding(true)} className="w-full">
          <Plus className="size-4" /> Add a place
        </Button>
      )}
    </div>
  );
}

function AddPlace({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [tag, setTag] = useState("home");
  const [custom, setCustom] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Suggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [place, setPlace] = useState<Suggestion | null>(null);
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/places?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        setResults(((await res.json()) as { places?: Suggestion[] }).places ?? []);
      } catch {
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  const locate = () => {
    navigator.geolocation?.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        if (!inServiceArea(lat, lng)) return setError("You seem to be outside Addis Ababa.");
        const r = (await (await fetch(`/api/places?lat=${lat}&lng=${lng}`)).json()) as { name: string; context: string };
        setPlace({ id: "gps", name: r.name, context: r.context, lat, lng });
      },
      () => setError("We couldn't get your location."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const save = () => {
    const finalTag = tag === "other" ? custom : tag;
    if (!place) return setError("Choose the place first.");
    start(async () => {
      const res = await savePlaceAction({ tag: finalTag, label: place.name, context: place.context, details, lat: place.lat, lng: place.lng });
      if (!res.ok) return setError(res.error);
      onDone();
    });
  };

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap gap-2">
        {[...TAGS, { id: "other", label: "Other", icon: Star }].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTag(t.id)}
            className={cx("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm", tag === t.id ? "border-ink bg-ink text-white" : "border-line-strong hover:border-ink/40")}
          >
            <t.icon className="size-4" /> {t.label}
          </button>
        ))}
      </div>
      {tag === "other" && <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Name it — e.g. Shop, Mum's house" maxLength={30} />}

      {place ? (
        <div className="flex items-center gap-3 rounded-xl bg-paper p-3">
          <MapPin className="size-5 shrink-0 text-brand" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{place.name}</p>
            <p className="truncate text-xs text-muted">{place.context}</p>
          </div>
          <button type="button" onClick={() => setPlace(null)} className="text-sm text-brand hover:underline">
            Change
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-line-strong">
          <div className="flex items-center gap-2 px-3">
            <Search className="size-4 text-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a building, street or landmark" className="h-11 flex-1 bg-transparent outline-none" />
            {searching && <LoaderCircle className="size-4 animate-spin text-muted" />}
          </div>
          <ul className="max-h-60 overflow-y-auto border-t border-line">
            <li>
              <button type="button" onClick={locate} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm text-brand hover:bg-paper">
                <LocateFixed className="size-4" /> Use my current location
              </button>
            </li>
            {query.trim().length >= 2 &&
              results.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setPlace(r)} className="flex w-full flex-col px-3 py-2 text-left hover:bg-paper">
                    <span className="text-sm font-medium">{r.name}</span>
                    <span className="text-xs text-muted">{r.context}</span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}
      <Input value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Landmark & directions — e.g. blue gate, 3rd floor" maxLength={200} />
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button variant="secondary" onClick={onCancel} className="flex-1">
          Cancel
        </Button>
        <Button onClick={save} disabled={pending} className="flex-1">
          {pending ? "Saving…" : "Save place"}
        </Button>
      </div>
    </Card>
  );
}
