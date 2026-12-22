import { io } from "next/cache";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader } from "@/components/ops/kit";
import { Badge, Card, EmptyState, Skeleton } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { displayPhone, formatDateTime } from "@/lib/format";
import { listMessages } from "@/lib/notify";

export const metadata: Metadata = { title: "SMS log" };

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-[600px]" /></div>}>
      <Messages />
    </Suspense>
  );
}

async function Messages() {
  await io();
  await requireStaff();
  const messages = listMessages(300);
  const live = !!process.env.AFROMESSAGE_TOKEN;
  return (
    <>
      <AutoRefresh intervalMs={10000} />
      <PageHeader
        title="SMS log"
        subtitle={live ? "Messages are delivered through AfroMessage." : "Outbox mode: messages are recorded here but not sent. Set AFROMESSAGE_TOKEN to send real SMS."}
      />
      <div className="p-6">
        <Card className="overflow-hidden">
          {messages.length === 0 ? (
            <EmptyState title="No messages yet" body="Customers and riders get SMS updates as orders move through each stage." />
          ) : (
            <ul className="divide-y divide-line">
              {messages.map((m) => (
                <li key={m.id} className="grid gap-1 px-5 py-3 text-sm md:grid-cols-[160px_140px_1fr_auto] md:items-center md:gap-4">
                  <span className="text-xs text-muted tabular">{formatDateTime(m.createdAt)}</span>
                  <span className="tabular">{displayPhone(m.toPhone)}</span>
                  <span className="text-ink-2">
                    {m.orderCode && (
                      <Link href={`/ops/orders/${m.orderCode}`} className="mr-2 font-mono text-xs text-brand hover:underline">
                        {m.orderCode}
                      </Link>
                    )}
                    {m.body}
                  </span>
                  <Badge tone={m.status === "sent" ? "brand" : m.status === "failed" ? "danger" : "neutral"}>{m.error ?? m.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
