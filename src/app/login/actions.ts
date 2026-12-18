"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { checkPassword, createSessionToken, SESSION_COOKIE } from "@/lib/session";

// Simple in-memory throttle: slows brute-force attempts against the single password.
const attempts = new Map<string, { count: number; until: number }>();

export async function login(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const nextRaw = String(formData.get("next") ?? "/");
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";

  const key = "global";
  const a = attempts.get(key);
  if (a && a.until > Date.now()) {
    await new Promise((r) => setTimeout(r, 2000));
    redirect(`/login?error=1&next=${encodeURIComponent(next)}`);
  }

  if (!(await checkPassword(password))) {
    const count = (a?.count ?? 0) + 1;
    attempts.set(key, { count, until: count >= 5 ? Date.now() + 60_000 : 0 });
    await new Promise((r) => setTimeout(r, 500));
    redirect(`/login?error=1&next=${encodeURIComponent(next)}`);
  }
  attempts.delete(key);

  const { token, expires } = await createSessionToken();
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
  redirect(next);
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
