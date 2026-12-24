import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { currentUser, listUsers, updateUser, type StaffUser } from "@/lib/auth";
import {
  closeFeedback,
  completeRefund,
  financeReceiptUrl,
  initiateRefund,
  listFeedback,
  listOrders,
  listRefunds,
  ordersExportUrl,
  reconcile,
  refundCandidates,
  verifyAuditChain,
  type ChainResult,
  type FeedbackRow,
  type FinanceOrder,
  type OrdersQuery,
  type ReconResult,
  type RefundCandidate,
  type RefundRow,
} from "@/lib/security-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/admin-tools")({
  head: () => ({ meta: [{ title: "Finance & admin tools — KMCLU" }] }),
  component: AdminTools,
});

type Tab = "payments" | "refunds" | "reconcile" | "feedback" | "security";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const ist = (d: string | null) => (d ? new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: false }) : "—");

function AdminTools() {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("payments");

  useEffect(() => {
    void currentUser().then((u) => {
      setUser(u);
      setReady(true);
    });
  }, []);

  if (!ready) return null;
  const isAdmin = user?.role === "admin";
  const allowed = isAdmin || user?.role === "finance";
  const tabs: Tab[] = isAdmin ? ["payments", "refunds", "reconcile", "feedback", "security"] : ["payments", "refunds", "reconcile"];
  const label: Record<Tab, string> = { payments: "Payments", refunds: "Refunds", reconcile: "Bank reconciliation", feedback: "Feedback", security: "Security" };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground">KMCLU</p>
            <h1 className="text-base font-semibold">Finance &amp; admin tools</h1>
          </div>
          <div className="flex gap-4 text-sm">
            {isAdmin && <Link to="/admin" className="text-muted-foreground hover:text-foreground">Admin panel</Link>}
            <Link to="/account" className="text-muted-foreground hover:text-foreground">My account</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        {!user ? (
          <p className="text-sm">
            Please <Link to="/login" className="underline">sign in</Link>.
          </p>
        ) : !allowed ? (
          <p className="text-sm">Only admin and finance accounts can use this page.</p>
        ) : (
          <>
            <nav className="flex flex-wrap gap-2 border-b border-border pb-3" aria-label="Tools">
              {tabs.map((x) => (
                <button
                  key={x}
                  onClick={() => setTab(x)}
                  aria-current={tab === x ? "page" : undefined}
                  className={`rounded-md px-3 py-1.5 text-sm transition ${tab === x ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
                >
                  {label[x]}
                </button>
              ))}
            </nav>
            <div className="mt-6">
              {tab === "payments" && <Payments />}
              {tab === "refunds" && <Refunds me={user} />}
              {tab === "reconcile" && <Reconcile />}
              {tab === "feedback" && isAdmin && <Feedback />}
              {tab === "security" && isAdmin && <Security />}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function ErrorLine({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="mt-3 rounded border border-red-300 bg-red-50 p-2 text-sm text-red-800">
      {text}
    </p>
  ) : null;
}

// ---------------------------------------------------------------------------

function Payments() {
  const [q, setQ] = useState<OrdersQuery>({ status: "paid" });
  const [rows, setRows] = useState<FinanceOrder[]>([]);
  const [meta, setMeta] = useState({ total: 0, paid_total: 0 });
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const r = await listOrders(q);
    if (!r.ok) return setError(r.error);
    setError("");
    setRows(r.data.data);
    setMeta({ total: r.data.meta.total, paid_total: (r.data.meta as unknown as { paid_total?: number }).paid_total ?? 0 });
  }, [q]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section aria-labelledby="pay-h">
      <h2 id="pay-h" className="text-lg font-semibold">Payments</h2>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="grid gap-1">
          <Label htmlFor="pq-status">Status</Label>
          <select id="pq-status" value={q.status ?? ""} onChange={(e) => setQ({ ...q, status: e.target.value || undefined, page: 1 })} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
            <option value="">All</option>
            <option value="paid">Paid</option>
            <option value="created">Pending</option>
            <option value="failed">Failed</option>
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={q.flagged === "true"} onChange={(e) => setQ({ ...q, flagged: e.target.checked ? "true" : undefined, page: 1 })} />
          Flagged only
        </label>
        <div className="grid gap-1">
          <Label htmlFor="pq-from">From</Label>
          <Input id="pq-from" type="date" value={q.from ?? ""} onChange={(e) => setQ({ ...q, from: e.target.value || undefined })} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="pq-to">To</Label>
          <Input id="pq-to" type="date" value={q.to ?? ""} onChange={(e) => setQ({ ...q, to: e.target.value || undefined })} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="pq-q">Search</Label>
          <Input id="pq-q" placeholder="Receipt, order id, enrollment" value={q.q ?? ""} onChange={(e) => setQ({ ...q, q: e.target.value || undefined, page: 1 })} />
        </div>
        <a href={ordersExportUrl(q)} className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm hover:bg-accent">
          Export CSV
        </a>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        {meta.total} orders · paid total {inr(meta.paid_total)}
      </p>
      <ErrorLine text={error} />
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase text-muted-foreground">
            <tr>
              <th className="py-2 pr-3">Receipt / order</th>
              <th className="py-2 pr-3">Student</th>
              <th className="py-2 pr-3">Purpose</th>
              <th className="py-2 pr-3">Amount</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Paid at (IST)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((o) => (
              <tr key={o.id} className="align-top">
                <td className="py-2 pr-3 font-mono text-xs">
                  {o.receipt_no ? (
                    <a href={financeReceiptUrl(o.id)} target="_blank" rel="noopener noreferrer" className="underline">
                      {o.receipt_no}
                    </a>
                  ) : (
                    "—"
                  )}
                  <div className="text-muted-foreground">{o.gateway_order_id}</div>
                </td>
                <td className="py-2 pr-3">
                  {o.full_name ?? "—"}
                  <div className="text-xs text-muted-foreground">{o.enrollment_no}</div>
                </td>
                <td className="py-2 pr-3">{o.purpose}</td>
                <td className="py-2 pr-3">
                  {inr(o.amount)}
                  {o.refunded > 0 && <div className="text-xs text-amber-800">refunded {inr(o.refunded)}</div>}
                </td>
                <td className="py-2 pr-3">
                  {o.status}
                  {o.flag && <div className="text-xs font-semibold text-red-700">{o.flag.replaceAll("_", " ")}</div>}
                </td>
                <td className="py-2">{ist(o.paid_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Refunds({ me }: { me: StaffUser }) {
  const [candidates, setCandidates] = useState<RefundCandidate[]>([]);
  const [refunds, setRefunds] = useState<RefundRow[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [c, r] = await Promise.all([refundCandidates(), listRefunds()]);
    if (c.ok) setCandidates(c.data);
    if (r.ok) setRefunds(r.data);
    if (!c.ok) setError(c.error);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function start(c: RefundCandidate) {
    const amountText = window.prompt(`Refund amount for ${c.receipt_no ?? c.order_id} (max ${c.amount - c.refunded})`, String(c.amount - c.refunded));
    if (!amountText) return;
    const reason = window.prompt("Reason (kept in the audit log)", c.reason);
    if (!reason) return;
    const r = await initiateRefund(c.order_id, Number(amountText), reason);
    if (!r.ok) setError(r.error);
    await load();
  }

  async function close(r: RefundRow, outcome: "completed" | "failed") {
    const note = outcome === "failed" ? window.prompt("Why did it fail?") ?? undefined : window.prompt("Bank / gateway reference (optional)") ?? undefined;
    const res = await completeRefund(r.id, outcome, note);
    if (!res.ok) setError(res.error);
    await load();
  }

  return (
    <section aria-labelledby="ref-h" className="grid gap-8">
      <div>
        <h2 id="ref-h" className="text-lg font-semibold">Payments that may need a refund</h2>
        <p className="mt-1 text-sm text-muted-foreground">Nothing is refunded automatically. A second person confirms each refund once the money has left (maker-checker).</p>
        <ErrorLine text={error} />
        {candidates.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">None.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm">
            {candidates.map((c) => (
              <li key={c.order_id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span>
                  <span className="font-mono">{c.receipt_no ?? c.order_id}</span> · {inr(c.amount)} · {c.reason}
                  {c.refunded > 0 && ` · already ${inr(c.refunded)}`}
                </span>
                <Button size="sm" variant="outline" onClick={() => void start(c)}>
                  Start refund
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h2 className="text-lg font-semibold">Refunds</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">Receipt</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Reason</th>
                <th className="py-2 pr-3">Started by</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {refunds.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-3 font-mono text-xs">{r.paymentOrder.receiptNo ?? r.paymentOrder.gatewayOrderId}</td>
                  <td className="py-2 pr-3">{inr(r.amount)}</td>
                  <td className="py-2 pr-3">{r.reason}</td>
                  <td className="py-2 pr-3 text-xs">
                    {r.initiatedByEmail}
                    <div className="text-muted-foreground">{ist(r.createdAt)}</div>
                  </td>
                  <td className="py-2 pr-3">
                    {r.status}
                    {r.completedByEmail && <div className="text-xs text-muted-foreground">by {r.completedByEmail}</div>}
                  </td>
                  <td className="py-2">
                    {r.status === "initiated" &&
                      (r.initiatedByEmail === me.email ? (
                        <span className="text-xs text-muted-foreground">Another person must confirm</span>
                      ) : (
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => void close(r, "completed")}>Money sent</Button>
                          <Button size="sm" variant="outline" onClick={() => void close(r, "failed")}>Failed</Button>
                        </div>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Reconcile() {
  const [result, setResult] = useState<ReconResult | null>(null);
  const [error, setError] = useState("");
  return (
    <section aria-labelledby="rec-h">
      <h2 id="rec-h" className="text-lg font-semibold">Bank reconciliation</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Upload the gateway&apos;s settlement CSV (columns: order_id, amount, status). The portal lists every difference with its paid orders. Each run is audit-logged.
      </p>
      <Label htmlFor="rec-file" className="mt-4 block">Settlement file</Label>
      <input
        id="rec-file"
        type="file"
        accept=".csv,text/csv"
        className="mt-1 text-sm"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const r = await reconcile(f);
          if (!r.ok) return setError(r.error);
          setError("");
          setResult(r.data);
        }}
      />
      <ErrorLine text={error} />
      {result && (
        <div className="mt-4">
          <p className="text-sm">
            Bank rows {result.summary.bankRows} · portal paid {result.summary.portalPaid} ({inr(result.summary.portalPaidTotal)}) · bank paid {inr(result.summary.bankPaidTotal)} ·{" "}
            <strong className={result.summary.issues ? "text-red-700" : "text-emerald-700"}>{result.summary.issues} differences</strong>
          </p>
          {result.issues.length > 0 && (
            <table className="mt-3 w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3">Issue</th>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Receipt</th>
                  <th className="py-2 pr-3">Portal</th>
                  <th className="py-2">Bank</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.issues.map((i) => (
                  <tr key={i.gateway_order_id + i.issue}>
                    <td className="py-2 pr-3">{i.issue}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{i.gateway_order_id}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{i.receipt_no ?? "—"}</td>
                    <td className="py-2 pr-3">{i.portal_amount === null ? "—" : inr(i.portal_amount)}</td>
                    <td className="py-2">{i.bank_amount === null ? "—" : inr(i.bank_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function Feedback() {
  const [status, setStatus] = useState<"open" | "closed">("open");
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const load = useCallback(async () => {
    const r = await listFeedback(status);
    if (r.ok) setRows(r.data);
  }, [status]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <section aria-labelledby="fb-h">
      <div className="flex items-center gap-3">
        <h2 id="fb-h" className="text-lg font-semibold">Feedback &amp; grievances</h2>
        <select value={status} onChange={(e) => setStatus(e.target.value as "open" | "closed")} className="h-9 rounded-md border border-input bg-background px-2 text-sm" aria-label="Status">
          <option value="open">Open</option>
          <option value="closed">Closed</option>
        </select>
      </div>
      <ul className="mt-4 divide-y divide-border text-sm">
        {rows.length === 0 && <li className="py-2 text-muted-foreground">None.</li>}
        {rows.map((f) => (
          <li key={f.id} className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                {f.category} · <span className="font-mono">{f.id.slice(0, 8).toUpperCase()}</span> · {ist(f.createdAt)}
              </span>
              {f.status === "open" && (
                <Button size="sm" variant="outline" onClick={() => void closeFeedback(f.id).then(load)}>
                  Mark closed
                </Button>
              )}
            </div>
            <p className="mt-1 whitespace-pre-wrap">{f.message}</p>
            <p className="mt-1 text-xs text-muted-foreground">{[f.name, f.email, f.phone].filter(Boolean).join(" · ") || "Anonymous"}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Security() {
  const [chain, setChain] = useState<ChainResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    void listUsers().then(setUsers);
  }, []);

  return (
    <section className="grid gap-8">
      <div>
        <h2 className="text-lg font-semibold">Audit log integrity</h2>
        <p className="mt-1 text-sm text-muted-foreground">Recomputes the hash chain of every audit entry. Any edited or deleted row is reported. Also runs daily from cron (npm run audit:verify).</p>
        <Button
          className="mt-3"
          disabled={checking}
          onClick={async () => {
            setChecking(true);
            const r = await verifyAuditChain();
            setChecking(false);
            setChain(r.ok ? r.data : { ok: false, checked: 0, legacy: 0, reason: r.error });
          }}
        >
          {checking ? "Checking…" : "Check now"}
        </Button>
        {chain && (
          <p role="status" className={`mt-3 text-sm ${chain.ok ? "text-emerald-800" : "text-red-700"}`}>
            {chain.ok
              ? `Intact — ${chain.checked} entries verified${chain.legacy ? `, ${chain.legacy} older entries from before the chain` : ""}.`
              : `BROKEN at entry #${chain.brokenAtSeq ?? "?"}: ${chain.reason}. Report to the nodal officer.`}
          </p>
        )}
      </div>
      <div>
        <h2 className="text-lg font-semibold">Two-step login reset</h2>
        <p className="mt-1 text-sm text-muted-foreground">Use only when a staff member has lost their phone and their recovery codes. They must set it up again at next sign-in. Audit-logged.</p>
        {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
        <ul className="mt-3 divide-y divide-border text-sm">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {u.name} · {u.email} · {u.role} · {u.active ? "active" : "deactivated"} · two-step {u.totp_enabled ? "on" : "off"}
              </span>
              {u.totp_enabled && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    if (!window.confirm(`Reset two-step login for ${u.email}?`)) return;
                    const r = await updateUser(u.id, { resetMfa: true });
                    setMsg(r.ok ? `Reset for ${u.email}.` : r.error);
                    void listUsers().then(setUsers);
                  }}
                >
                  Reset
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
