"use server";

import { redirect } from "next/navigation";
import { homeFor, signIn, signOut } from "@/lib/auth";

export async function login(_: { error?: string } | undefined, formData: FormData) {
  const identifier = String(formData.get("identifier") ?? "");
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");
  if (!identifier || !password) return { error: "Enter your phone or email and password." };
  const user = await signIn(identifier, password);
  if (!user) return { error: "That login and password don't match." };
  const home = homeFor(user.role);
  redirect(next.startsWith(home) ? next : home);
}

export async function logoutEverywhere() {
  await signOut();
  redirect("/login");
}
