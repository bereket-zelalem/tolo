"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AccountError, currentCustomer, deletePlace, requestCode, savePlace, signOutCustomer, updateCustomerName, verifyCode } from "@/lib/customers";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function fail(err: unknown): { ok: false; error: string } {
  if (err instanceof AccountError) return { ok: false, error: err.message };
  console.error(err);
  return { ok: false, error: "Something went wrong. Please try again." };
}

export async function requestCodeAction(phone: string): Promise<Result<{ phone: string; demoCode?: string }>> {
  try {
    return { ok: true, ...requestCode(phone) };
  } catch (err) {
    return fail(err);
  }
}

export async function verifyCodeAction(phone: string, code: string): Promise<Result<{ needsName: boolean }>> {
  try {
    const c = await verifyCode(phone, code);
    return { ok: true, needsName: !c.name };
  } catch (err) {
    return fail(err);
  }
}

export async function saveNameAction(name: string): Promise<Result> {
  const c = await currentCustomer();
  if (!c) return { ok: false, error: "Sign in first." };
  try {
    updateCustomerName(c.id, name);
    revalidatePath("/account");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function savePlaceAction(p: { id?: number; tag: string; label: string; context: string; details: string; lat: number; lng: number }): Promise<Result> {
  const c = await currentCustomer();
  if (!c) return { ok: false, error: "Sign in first." };
  try {
    savePlace(c.id, p);
    revalidatePath("/account");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deletePlaceAction(id: number): Promise<Result> {
  const c = await currentCustomer();
  if (!c) return { ok: false, error: "Sign in first." };
  deletePlace(c.id, id);
  revalidatePath("/account");
  return { ok: true };
}

export async function customerSignOut() {
  await signOutCustomer();
  redirect("/");
}
