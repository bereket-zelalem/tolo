"use client";

import { useState, useTransition } from "react";
import { assignAction, cancelAction, unassignAction, type ActionResult } from "@/app/actions/ops";
import { Button, cx, Input, Select } from "@/components/ui";
import type { OrderStatus } from "@/lib/types";

export function OrderControls({
  orderId,
  status,
  options,
}: {
  orderId: number;
  status: OrderStatus;
  options: { id: number; label: string }[];
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [driver, setDriver] = useState(options[0]?.id ? String(options[0].id) : "");
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await fn();
      setMsg(res.ok ? { ok: true, text: res.message ?? "Saved." } : { ok: false, text: res.error });
      if (res.ok) setCancelling(false);
    });

  const canAssign = ["placed", "assigned", "en_route_pickup"].includes(status);
  const canUnassign = ["assigned", "en_route_pickup"].includes(status);
  const canCancel = ["pending_payment", "placed", "assigned", "en_route_pickup"].includes(status);
  if (!canAssign && !canCancel) return null;

  return (
    <div className="space-y-3">
      {canAssign && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-ink-2">{status === "placed" ? "Assign rider" : "Reassign rider"}</p>
          {options.length ? (
            <div className="flex gap-2">
              <Select value={driver} onChange={(e) => setDriver(e.target.value)} className="h-10 text-sm">
                {options.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </Select>
              <Button disabled={pending || !driver} onClick={() => run(() => assignAction(orderId, Number(driver)))}>
                Assign
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted">No riders of this vehicle type are online.</p>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {canUnassign && (
          <Button variant="secondary" size="sm" disabled={pending} onClick={() => run(() => unassignAction(orderId))}>
            Return to queue
          </Button>
        )}
        {canCancel && !cancelling && (
          <Button variant="danger" size="sm" disabled={pending} onClick={() => setCancelling(true)}>
            Cancel order
          </Button>
        )}
      </div>
      {cancelling && (
        <div className="space-y-2 rounded-xl border border-danger/30 bg-danger-soft/50 p-3">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (sent to the customer)" className="h-10 text-sm" />
          <div className="flex gap-2">
            <Button variant="danger" size="sm" disabled={pending} onClick={() => run(() => cancelAction(orderId, reason))}>
              Confirm cancellation
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setCancelling(false)}>
              Keep order
            </Button>
          </div>
          <p className="text-xs text-ink-2">Prepaid orders are refunded automatically.</p>
        </div>
      )}
      {msg && <p className={cx("text-sm", msg.ok ? "text-brand-ink" : "text-danger")}>{msg.text}</p>}
    </div>
  );
}
