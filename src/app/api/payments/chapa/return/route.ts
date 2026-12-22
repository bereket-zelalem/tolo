import { redirect } from "next/navigation";
import { autoAssign, autoDispatchEnabled } from "@/lib/dispatch";
import { getPayment, verifyChapa } from "@/lib/payments";
import { getOrder } from "@/lib/orders";

/** Where Chapa sends the customer back to after checkout. */
export async function GET(req: Request) {
  const ref = new URL(req.url).searchParams.get("tx_ref");
  const payment = ref ? getPayment(ref) : null;
  if (!ref || !payment) redirect("/");
  const order = (await verifyChapa(ref)) ?? getOrder(payment.orderId);
  if (order?.status === "placed" && autoDispatchEnabled()) autoAssign(order.id);
  redirect(`/track/${order?.code}${order?.paymentStatus === "paid" ? "?paid=1" : ""}`);
}
