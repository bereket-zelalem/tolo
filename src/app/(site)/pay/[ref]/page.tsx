import { io } from "next/cache";
import { FlaskConical, Smartphone } from "lucide-react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { abandonPayment, approvePayment } from "@/app/actions/customer";
import { Button, Card, Skeleton } from "@/components/ui";
import { displayPhone, formatBirr } from "@/lib/format";
import { getOrder } from "@/lib/orders";
import { getPayment, PAYMENT_LABELS } from "@/lib/payments";
import type { PaymentMethod } from "@/lib/types";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

/**
 * Sandbox checkout. Stands in for the provider's hosted payment page until
 * merchant credentials are configured. It never asks for a PIN or card.
 */
export default function PayPage({ params }: PageProps<"/pay/[ref]">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-16"><Skeleton className="h-80" /></div>}>
      <Pay params={params} />
    </Suspense>
  );
}

async function Pay({ params }: Pick<PageProps<"/pay/[ref]">, "params">) {
  await io();
  const { ref } = await params;
  const payment = getPayment(ref);
  if (!payment) notFound();
  const order = getOrder(payment.orderId)!;
  if (payment.status === "paid" || order.paymentStatus === "paid") redirect(`/track/${order.code}`);

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="mb-4 flex items-center gap-2 rounded-xl bg-sun-soft px-3 py-2 text-xs text-[#8a5a00]">
        <FlaskConical className="size-4 shrink-0" />
        Sandbox checkout. No real money moves. Configure provider credentials to go live.
      </div>
      <Card className="overflow-hidden">
        <div className="bg-ink px-6 py-5 text-white">
          <p className="text-xs text-white/60">Pay with</p>
          <p className="mt-1 flex items-center gap-2 text-lg font-semibold">
            <Smartphone className="size-5" /> {PAYMENT_LABELS[payment.provider as PaymentMethod]}
          </p>
        </div>
        <div className="space-y-4 p-6">
          <div className="flex justify-between text-sm">
            <span className="text-muted">Merchant</span>
            <span className="font-medium">Tolo Delivery</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted">Order</span>
            <span className="font-mono">{order.code}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted">Payer</span>
            <span>{displayPhone(order.senderPhone)}</span>
          </div>
          <div className="flex items-baseline justify-between border-t border-line pt-4">
            <span className="text-sm text-muted">Amount</span>
            <span className="text-2xl font-semibold tabular">{formatBirr(payment.amount)}</span>
          </div>
          <form action={approvePayment.bind(null, ref)}>
            <Button size="lg" className="w-full">Approve payment</Button>
          </form>
          <form action={abandonPayment.bind(null, ref)}>
            <Button size="lg" variant="ghost" className="w-full">Cancel and go back</Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
