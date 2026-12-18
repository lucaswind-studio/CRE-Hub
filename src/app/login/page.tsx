import { login } from "./actions";

export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <form action={login} className="card card-pad w-full max-w-sm space-y-4">
        <div>
          <h1 className="h1">CRE Hub</h1>
          <p className="muted">Enter your password to continue.</p>
        </div>
        <input type="hidden" name="next" value={next ?? "/"} />
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" className="input" autoFocus required autoComplete="current-password" />
        </div>
        {error && <p className="text-sm text-red-600">Wrong password.</p>}
        <button className="btn-primary w-full">Sign in</button>
      </form>
    </main>
  );
}
