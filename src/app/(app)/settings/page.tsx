import { Field } from "@/components/ContactForm";
import { getCommissionDefaults, getThresholds } from "@/lib/settings";
import { saveSettings } from "./actions";
import { logout } from "@/app/login/actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [t, c] = await Promise.all([getThresholds(), getCommissionDefaults()]);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="h1">Settings</h1>
      <form action={saveSettings} className="space-y-4">
        <section className="card card-pad space-y-3">
          <div>
            <h2 className="h2">Analyzer thresholds</h2>
            <p className="muted">Metrics outside these turn amber or red. These are your underwriting standards, not market data.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Market cap rate (%)" name="marketCapRate" defaultValue={t.marketCapRate} inputMode="decimal" placeholder="e.g. your current small-bay comps" />
            <Field label="Minimum DSCR (x)" name="minDscr" defaultValue={t.minDscr} inputMode="decimal" />
            <Field label="Minimum cash-on-cash (%)" name="minCashOnCash" defaultValue={t.minCashOnCash} inputMode="decimal" />
            <Field label="Maximum LTV (%)" name="maxLtv" defaultValue={t.maxLtv} inputMode="decimal" />
            <Field label="Minimum debt yield (%)" name="minDebtYield" defaultValue={t.minDebtYield} inputMode="decimal" />
            <Field label="Min. net effective rent (% of asking)" name="minNerPctOfAsking" defaultValue={t.minNerPctOfAsking} inputMode="decimal" />
          </div>
        </section>
        <section className="card card-pad space-y-3">
          <h2 className="h2">Commission defaults</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Co-broke share (%)" name="coBrokePct" defaultValue={c.coBrokePct} inputMode="decimal" />
            <Field label="Your split after house (%)" name="yourSplitPct" defaultValue={c.yourSplitPct} inputMode="decimal" />
          </div>
        </section>
        <div className="flex justify-end"><button className="btn-primary">Save settings</button></div>
      </form>
      <form action={logout} className="card card-pad flex items-center justify-between">
        <span className="muted">Signed in on this device for 30 days.</span>
        <button className="btn-secondary">Sign out</button>
      </form>
    </div>
  );
}
