import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { currentUser, type StaffUser } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { formatDateIN, useEvalT } from "@/lib/evaluation-i18n";
import {
  challengesExportUrl,
  confirmEval,
  getEvalQueue,
  getEvalReport,
  getEvalSettings,
  importPapersCsv,
  rejectEval,
  saveEvalSettings,
  staffScanUrl,
  uploadEvalScan,
  type EvalReport,
  type EvalSettings,
  type EvalStatus,
  type EvalType,
  type StaffEvalRequest,
} from "@/lib/evaluation-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/evaluation-desk")({
  head: () => ({ meta: [{ title: "Evaluation desk — KMCLU" }] }),
  component: EvaluationDesk,
});

const STATUSES: EvalStatus[] = ["payment_due", "paid", "confirmed", "copy_shared", "challenge_confirmed", "rejected"];

function EvaluationDesk() {
  const t = useEvalT();
  const [user, setUser] = useState<StaffUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void currentUser().then((u) => {
      setUser(u);
      setReady(true);
    });
  }, []);

  if (!ready) return null;

  return (
    <div className="min-h-screen bg-slate-50/50 text-foreground">
      <header className="border-b border-border/80 bg-background/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <h1 className="font-serif text-xl font-bold">{t("desk.title")}</h1>
          <Link to="/staff" className="text-sm text-muted-foreground underline underline-offset-4">
            Staff
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        {!user ? (
          <p className="text-sm">
            {t("desk.signin")}{" "}
            <Link to="/staff" className="font-medium text-primary underline underline-offset-4">
              {t("desk.signinLink")}
            </Link>
          </p>
        ) : user.role !== "coe" && user.role !== "admin" ? (
          <p className="text-sm">{t("desk.noAccess")}</p>
        ) : (
          <>
            <Queue />
            {user.role === "admin" && <AdminPanel />}
          </>
        )}
      </main>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Queue (COE + admin)
// -----------------------------------------------------------------------------

function Queue() {
  const t = useEvalT();
  const { lang } = useI18n();
  const [status, setStatus] = useState<EvalStatus | "">("");
  const [type, setType] = useState<EvalType | "">("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<StaffEvalRequest[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<StaffEvalRequest | null>(null);
  const [reason, setReason] = useState("");
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const load = useCallback(async () => {
    const res = await getEvalQueue({ status: status || undefined, type: type || undefined, q: q || undefined, page });
    if (!res.ok) return setError(res.error);
    setError("");
    setItems(res.data.data);
    setTotal(res.data.meta.total);
  }, [status, type, q, page]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(id: string, fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusyId(id);
    const res = await fn();
    setBusyId(null);
    if (!res.ok) setError(res.error ?? "Error");
    await load();
  }

  const pageSize = 20;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section aria-labelledby="desk-queue" className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs">
      <h2 id="desk-queue" className="text-lg font-semibold">
        {t("desk.queue")} ({total})
      </h2>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1">
          <Label htmlFor="desk-status">{t("desk.filter.status")}</Label>
          <select
            id="desk-status"
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value as EvalStatus | "");
            }}
          >
            <option value="">{t("desk.filter.all")}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`ev.status.${s}` as Parameters<typeof t>[0])}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="desk-type">{t("desk.filter.type")}</Label>
          <select
            id="desk-type"
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={type}
            onChange={(e) => {
              setPage(1);
              setType(e.target.value as EvalType | "");
            }}
          >
            <option value="">{t("desk.filter.anyType")}</option>
            <option value="copy">{t("ev.type.copy")}</option>
            <option value="challenge">{t("ev.type.challenge")}</option>
          </select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="desk-q">{t("desk.search")}</Label>
          <Input
            id="desk-q"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">{t("desk.empty")}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-3">{t("ev.col.tracking")}</th>
                <th scope="col" className="py-2 pr-3">{t("desk.col.student")}</th>
                <th scope="col" className="py-2 pr-3">{t("ev.col.paper")}</th>
                <th scope="col" className="py-2 pr-3">{t("ev.col.type")}</th>
                <th scope="col" className="py-2 pr-3">{t("ev.col.status")}</th>
                <th scope="col" className="py-2">{t("ev.col.action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="py-3 pr-3 font-mono text-xs">
                    {r.tracking_code}
                    <div className="text-muted-foreground">{formatDateIN(r.paid_at ?? r.created_at, lang)}</div>
                  </td>
                  <td className="py-3 pr-3">
                    {r.full_name}
                    <div className="text-xs text-muted-foreground">{r.enrollment_no}</div>
                  </td>
                  <td className="py-3 pr-3">
                    {r.paper_code} — {r.subject_name}
                    <div className="text-xs text-muted-foreground">
                      {r.session} · Sem {r.semester}
                    </div>
                  </td>
                  <td className="py-3 pr-3">{t(r.type === "copy" ? "ev.type.copy" : "ev.type.challenge")}</td>
                  <td className="py-3 pr-3">
                    {t(`ev.status.${r.status}` as Parameters<typeof t>[0])}
                    {r.reject_reason && <div className="text-xs text-red-800">{r.reject_reason}</div>}
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-2">
                      {r.status === "paid" && (
                        <Button size="sm" disabled={busyId !== null} onClick={() => void run(r.id, () => confirmEval(r.id))}>
                          {t("desk.confirm")}
                        </Button>
                      )}
                      {r.type === "copy" && (r.status === "confirmed" || r.status === "copy_shared") && (
                        <>
                          <input
                            ref={(el) => {
                              fileInputs.current[r.id] = el;
                            }}
                            type="file"
                            accept="application/pdf,image/jpeg,image/png"
                            className="hidden"
                            aria-label={t("desk.upload")}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (file) void run(r.id, () => uploadEvalScan(r.id, file));
                            }}
                          />
                          <Button
                            size="sm"
                            variant={r.status === "confirmed" ? "default" : "outline"}
                            disabled={busyId !== null}
                            onClick={() => fileInputs.current[r.id]?.click()}
                          >
                            {r.status === "confirmed" ? t("desk.upload") : t("desk.replace")}
                          </Button>
                        </>
                      )}
                      {r.has_scan && (
                        <a href={staffScanUrl(r.id)} target="_blank" rel="noopener noreferrer" className="self-center text-sm text-primary underline underline-offset-4">
                          {t("desk.viewScan")}
                        </a>
                      )}
                      {(r.status === "payment_due" || r.status === "paid" || r.status === "confirmed") && (
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={busyId !== null}
                          onClick={() => {
                            setRejecting(r);
                            setReason("");
                          }}
                        >
                          {t("desk.reject")}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-4 flex items-center gap-3 text-sm">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          {t("common.prev")}
        </Button>
        <span>
          {page} / {pages}
        </span>
        <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
          {t("common.next")}
        </Button>
      </div>

      {rejecting && (
        <div role="dialog" aria-modal="true" aria-labelledby="reject-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            className="w-full max-w-md rounded-xl bg-card p-6 shadow-lg"
            onSubmit={(e) => {
              e.preventDefault();
              const target = rejecting;
              setRejecting(null);
              void run(target.id, () => rejectEval(target.id, reason.trim()));
            }}
          >
            <h3 id="reject-title" className="font-semibold">
              {t("desk.reject")}: {rejecting.tracking_code}
            </h3>
            <Label htmlFor="reject-reason" className="mt-4 block">
              {t("desk.rejectReason")}
            </Label>
            <textarea
              id="reject-reason"
              className="mt-1 h-24 w-full rounded-md border border-input bg-background p-2 text-sm"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={3}
              maxLength={300}
              required
              autoFocus
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setRejecting(null)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="destructive">
                {t("desk.reject")}
              </Button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

// -----------------------------------------------------------------------------
// Admin: settings, paper import, export, summary
// -----------------------------------------------------------------------------

function AdminPanel() {
  const t = useEvalT();
  const [settings, setSettings] = useState<EvalSettings | null>(null);
  const [report, setReport] = useState<EvalReport | null>(null);
  const [msg, setMsg] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    void getEvalSettings().then((r) => r.ok && setSettings(r.data));
    void getEvalReport().then((r) => r.ok && setReport(r.data));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    const res = await saveEvalSettings(settings);
    setMsg(res.ok ? t("desk.settings.saved") : res.error);
    if (res.ok) setSettings(res.data);
  }

  const num = (k: keyof EvalSettings) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setSettings((s) => (s ? { ...s, [k]: Number(e.target.value) } : s));

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-2">
      <section aria-labelledby="desk-settings" className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs">
        <h2 id="desk-settings" className="text-lg font-semibold">
          {t("desk.settings")}
        </h2>
        {settings && (
          <form onSubmit={save} className="mt-4 grid gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
              />
              {t("desk.settings.enabled")}
            </label>
            {(
              [
                ["copyWindowDays", "desk.settings.copyWindow"],
                ["challengeWindowDays", "desk.settings.challengeWindow"],
                ["copyFee", "desk.settings.copyFee"],
                ["challengeFee", "desk.settings.challengeFee"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="grid gap-1">
                <Label htmlFor={`set-${k}`}>{t(label)}</Label>
                <Input id={`set-${k}`} type="number" min={0} value={settings[k]} onChange={num(k)} required />
              </div>
            ))}
            <Button type="submit" className="justify-self-start">
              {t("desk.settings.save")}
            </Button>
            {msg && (
              <p role="status" className="text-sm text-muted-foreground">
                {msg}
              </p>
            )}
          </form>
        )}
      </section>

      <section aria-labelledby="desk-papers" className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs">
        <h2 id="desk-papers" className="text-lg font-semibold">
          {t("desk.papers")}
        </h2>
        <p className="mt-2 text-xs text-muted-foreground">{t("desk.papers.help")}</p>
        <Label htmlFor="papers-csv" className="mt-4 block">
          {t("desk.papers.import")}
        </Label>
        <input
          id="papers-csv"
          type="file"
          accept=".csv,text/csv"
          className="mt-1 text-sm"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const res = await importPapersCsv(file);
            setImportMsg(
              res.ok
                ? `Created ${res.data.created}, updated ${res.data.updated}, errors ${res.data.rowErrors.length}` +
                    (res.data.rowErrors.length ? ` — first: row ${res.data.rowErrors[0]!.row}: ${res.data.rowErrors[0]!.reason}` : "")
                : res.error,
            );
          }}
        />
        {importMsg && (
          <p role="status" className="mt-2 text-sm text-muted-foreground">
            {importMsg}
          </p>
        )}

        <h3 className="mt-6 font-semibold">{t("desk.export")}</h3>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <Label htmlFor="exp-from">From</Label>
            <Input id="exp-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="exp-to">To</Label>
            <Input id="exp-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <a href={challengesExportUrl(from || undefined, to || undefined)} className="inline-flex h-9 items-center rounded-md border border-input px-4 text-sm font-medium hover:bg-accent">
            CSV
          </a>
        </div>

        {report && (
          <>
            <h3 className="mt-6 font-semibold">{t("desk.report")}</h3>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">{t("desk.report.fees")}</dt>
              <dd>₹{report.fees_collected.toLocaleString("en-IN")}</dd>
              <dt className="text-muted-foreground">{t("desk.report.stuck")}</dt>
              <dd>{report.waiting_over_7_days}</dd>
              {report.counts.map((c) => (
                <div key={`${c.type}-${c.status}`} className="contents">
                  <dt className="text-muted-foreground">
                    {t(c.type === "copy" ? "ev.type.copy" : "ev.type.challenge")} · {t(`ev.status.${c.status}` as Parameters<typeof t>[0])}
                  </dt>
                  <dd>{c.count}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </section>
    </div>
  );
}
