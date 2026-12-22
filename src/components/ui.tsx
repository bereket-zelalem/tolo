import { Bike, Car, Motorbike, Truck, type LucideProps } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { DriverStatus, OrderStatus, VehicleClass } from "@/lib/types";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap";
const BUTTON_VARIANTS = {
  primary: "bg-brand text-white hover:bg-brand-ink",
  dark: "bg-ink text-white hover:bg-ink-2",
  secondary: "bg-card text-ink border border-line-strong hover:bg-paper",
  ghost: "text-ink-2 hover:bg-black/5",
  danger: "bg-card text-danger border border-danger/30 hover:bg-danger-soft",
};
const BUTTON_SIZES = { sm: "h-8 px-3 text-sm", md: "h-10 px-4 text-sm", lg: "h-12 px-5 text-base" };

export function buttonClass(variant: keyof typeof BUTTON_VARIANTS = "primary", size: keyof typeof BUTTON_SIZES = "md") {
  return cx(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size]);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof BUTTON_VARIANTS; size?: keyof typeof BUTTON_SIZES }) {
  return <button className={cx(buttonClass(variant, size), className)} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cx("rounded-2xl border border-line bg-card", className)} {...props} />;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h2 className="text-sm font-semibold text-ink">{children}</h2>
      {action}
    </div>
  );
}

export const inputClass =
  "w-full h-11 rounded-xl border border-line-strong bg-card px-3 text-[15px] text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(inputClass, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cx(inputClass, "appearance-none pr-8 bg-[length:16px] bg-[right_10px_center] bg-no-repeat", className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236c6f75' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cx(inputClass, "h-auto min-h-20 py-2.5", className)} {...props} />;
}

export function Field({ label, hint, error, children, className }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="block text-[13px] font-medium text-ink-2 mb-1.5">{label}</span>
      {children}
      {error ? <span className="block text-xs text-danger mt-1">{error}</span> : hint ? <span className="block text-xs text-muted mt-1">{hint}</span> : null}
    </label>
  );
}

const TONES = {
  neutral: "bg-black/[0.05] text-ink-2",
  brand: "bg-brand-soft text-brand-ink",
  sun: "bg-sun-soft text-[#8a5a00]",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};
export type Tone = keyof typeof TONES;

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONES[tone], className)}>{children}</span>;
}

export const STATUS_META: Record<OrderStatus, { label: string; tone: Tone }> = {
  pending_payment: { label: "Awaiting payment", tone: "neutral" },
  placed: { label: "Needs rider", tone: "sun" },
  assigned: { label: "Assigned", tone: "info" },
  en_route_pickup: { label: "To pickup", tone: "info" },
  picked_up: { label: "In transit", tone: "brand" },
  delivered: { label: "Delivered", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export function StatusBadge({ status, label }: { status: OrderStatus; label?: string }) {
  const m = STATUS_META[status];
  return <Badge tone={m.tone}>{label ?? m.label}</Badge>;
}

export function DriverStatusBadge({ status }: { status: DriverStatus }) {
  const map = { available: ["Available", "brand"], busy: ["On a job", "info"], offline: ["Offline", "neutral"] } as const;
  const [label, tone] = map[status];
  return (
    <Badge tone={tone}>
      <span className={cx("size-1.5 rounded-full", status === "available" ? "bg-brand" : status === "busy" ? "bg-info" : "bg-muted/60")} />
      {label}
    </Badge>
  );
}

export const VEHICLE_ICON: Record<VehicleClass, (p: LucideProps) => ReactNode> = {
  bicycle: (p) => <Bike {...p} />,
  motorbike: (p) => <Motorbike {...p} />,
  car: (p) => <Car {...p} />,
  truck: (p) => <Truck {...p} />,
};

export function VehicleIcon({ cls, ...p }: { cls: VehicleClass } & LucideProps) {
  return VEHICLE_ICON[cls](p);
}

export const VEHICLE_LABEL: Record<VehicleClass, string> = {
  bicycle: "Bicycle",
  motorbike: "Motorbike",
  car: "Car / Van",
  truck: "Truck",
};

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-2 font-semibold tracking-tight", light ? "text-white" : "text-ink", className)}>
      {/* A lowercase t drawn as a route, ending at the drop-off. */}
      <svg viewBox="0 0 64 64" className="size-8" aria-hidden>
        <rect width="64" height="64" rx="18" fill={light ? "#fff" : "#0d6e4f"} />
        <path d="M25 13v25a11 11 0 0 0 11 11h1" fill="none" stroke={light ? "#0d6e4f" : "#fff"} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M15 25h22" fill="none" stroke={light ? "#0d6e4f" : "#fff"} strokeWidth="8" strokeLinecap="round" />
        <circle cx="49.5" cy="49" r="5.5" fill="#f2b01e" />
      </svg>
      <span className="text-[19px] font-extrabold tracking-[-0.03em]">tolo</span>
    </span>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <p className="font-medium text-ink">{title}</p>
      {body && <p className="text-sm text-muted mt-1 max-w-sm">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-xl bg-black/[0.06]", className)} />;
}
