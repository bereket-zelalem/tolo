import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, nowIso } from "./db";
import { getDriverByUser } from "./fleet";
import { normalizePhone } from "./format";
import { verifyPassword } from "./passwords";
import type { Driver, Role, User } from "./types";

const COOKIE = "tolo_session";
const SESSION_DAYS = 14;

export async function signIn(identifier: string, password: string): Promise<User | null> {
  const raw = identifier.trim().toLowerCase();
  const phone = normalizePhone(raw);
  const login = phone ? "0" + phone.slice(4) : raw;
  const row = db().prepare("SELECT * FROM users WHERE login = ?").get(login) as
    | { id: number; name: string; login: string; role: Role; password_hash: string }
    | undefined;
  if (!row || !verifyPassword(password, row.password_hash)) return null;

  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 3600_000);
  db().prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(token, row.id, expires.toISOString());
  db().prepare("DELETE FROM sessions WHERE expires_at < ?").run(nowIso());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
  return { id: row.id, name: row.name, login: row.login, role: row.role };
}

/** Token sign-in for the mobile app: same credentials and sessions, returned as a bearer token instead of a cookie. */
export function issueStaffToken(identifier: string, password: string): { token: string; user: User } | null {
  const raw = identifier.trim().toLowerCase();
  const phone = normalizePhone(raw);
  const login = phone ? "0" + phone.slice(4) : raw;
  const row = db().prepare("SELECT * FROM users WHERE login = ?").get(login) as
    | { id: number; name: string; login: string; role: Role; password_hash: string }
    | undefined;
  if (!row || !verifyPassword(password, row.password_hash)) return null;
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + 30 * 24 * 3600_000);
  db().prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(token, row.id, expires.toISOString());
  return { token, user: { id: row.id, name: row.name, login: row.login, role: row.role } };
}

export function userForToken(token: string | null): User | null {
  if (!token) return null;
  const row = db()
    .prepare(`SELECT u.id, u.name, u.login, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?`)
    .get(token, nowIso()) as User | undefined;
  return row ? { ...row } : null;
}

export function revokeToken(token: string) {
  db().prepare("DELETE FROM sessions WHERE token = ?").run(token);
  db().prepare("DELETE FROM customer_sessions WHERE token = ?").run(token);
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) db().prepare("DELETE FROM sessions WHERE token = ?").run(token);
  jar.delete(COOKIE);
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = db()
    .prepare(
      `SELECT u.id, u.name, u.login, u.role FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ?`,
    )
    .get(token, nowIso()) as User | undefined;
  return row ? { ...row } : null;
});

export async function requireStaff(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login?next=/ops");
  if (user.role === "rider") redirect("/rider");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireStaff();
  if (user.role !== "admin") throw new Error("Only admins can do this.");
  return user;
}

export async function requireRider(): Promise<{ user: User; driver: Driver }> {
  const user = await currentUser();
  if (!user) redirect("/login?next=/rider");
  if (user.role !== "rider") redirect("/ops");
  const driver = getDriverByUser(user.id);
  // Cookies can't be cleared during render; the login page offers sign-out.
  if (!driver || !driver.active) redirect("/login?error=inactive");
  return { user, driver };
}

export function homeFor(role: Role) {
  return role === "rider" ? "/rider" : "/ops";
}
