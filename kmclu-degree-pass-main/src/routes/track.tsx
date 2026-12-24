import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, useCallback } from "react";
import { z } from "zod";
import {
  lookupByCredentials,
  initiatePayment,
  findByTrackingCode,
  certificateDownloadUrl,
  type DegreeRequest,
} from "@/lib/store";
import { degreeReceiptUrl } from "@/lib/security-api";
import { useCaptcha } from "@/components/captcha";
import { useT, tReason } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const searchSchema = z.object({
  e: z.string().optional(),
  r: z.string().optional(),
  d: z.string().optional(),
  t: z.string().optional(),
  payment: z.enum(["success", "failed"]).optional().catch(undefined),
});

export const Route = createFileRoute("/track")({
  head: () => ({
    meta: [
      { title: "Track Request — KMCLU" },
      {
        name: "description",
        content: "Track the verification status of your KMCLU document requests.",
      },
      { property: "og:title", content: "Track Request — KMCLU" },
      {
        property: "og:description",
        content: "Track the verification status of your KMCLU document requests.",
      },
    ],
  }),
  validateSearch: searchSchema,
  component: TrackPage,
});

function TrackPage() {
  const t = useT();
  const search = Route.useSearch();
  const captcha = useCaptcha();
  const [requests, setRequests] = useState<DegreeRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    enrollment_no: search.e ?? "",
    roll_no: search.r ?? "",
    dob: search.d ?? "",
  });

  const lookup = useCallback(
    async (values: typeof form) => {
      setError(null);
      setSearched(true);
      setLoading(true);
      try {
        const res = await lookupByCredentials(values.enrollment_no, values.roll_no, values.dob, { headers: captcha.headers() });
        captcha.reset();
        if (!res.ok) {
          setRequests([]);
          setError(res.error);
          return;
        }
        setRequests(res.data);
        if (res.data.length === 0) setError(t("track.err.notFound"));
      } finally {
        setLoading(false);
      }
    },
    [t, captcha],
  );

  const [pollExhausted, setPollExhausted] = useState(false);

  useEffect(() => {
    const code = search.t;
    if (!code) return;
    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load(trackingCode: string) {
      const found = await findByTrackingCode(trackingCode);
      if (cancelled) return;
      if (found) setRequests([found]);

      const unconfirmed = search.payment === "success" && found?.current_stage === "payment";
      if (unconfirmed && attempts < 5) {
        attempts++;
        timer = setTimeout(() => void load(trackingCode), 2000);
      } else if (unconfirmed) {
        setPollExhausted(true);
      }
    }

    void load(code);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [search.t, search.payment]);

  // Credential lookups need a CAPTCHA, so they never run automatically.
  // After a change, refresh the cards already shown by their tracking codes.
  useEffect(() => {
    const handler = () => {
      if (requests.length === 0) return;
      void Promise.all(requests.map((r) => findByTrackingCode(r.tracking_code))).then((list) =>
        setRequests(list.filter((x): x is DegreeRequest => !!x)),
      );
    };
    window.addEventListener("kmclu:changed", handler);
    return () => window.removeEventListener("kmclu:changed", handler);
  }, [requests]);

  return (
    <div className="min-h-screen bg-slate-50/50 text-foreground selection:bg-amber-100 selection:text-amber-900">
      {/* Top Banner Notice */}
      <div className="bg-slate-900 px-4 py-2 text-center text-xs tracking-wider text-slate-300 border-b border-white/10">
        <span className="inline-block rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-amber-300 mr-2">
          Real-time
        </span>
        Clearance status updates automatically as departments review your files.
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md transition-all shadow-xs">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-3.5">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground shadow-2xs transition hover:border-border hover:bg-accent hover:text-foreground"
          >
            <span aria-hidden="true">←</span>
            {t("nav.back")}
          </Link>

          <div className="flex items-center gap-3">
            <img
              src="/OIP.webp"
              alt="KMCLU Crest"
              className="h-10 w-10 object-contain drop-shadow-sm transition-transform hover:scale-105"
            />
            <div className="text-right sm:text-left">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
                {t("brand.kmclu")}
              </p>
              <p className="font-serif text-xs font-bold text-foreground">
                {t("brand.portal")}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Content Area */}
      <main className="mx-auto max-w-3xl px-6 py-10 sm:py-14">
        {/* Title Header Card */}
        <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-800">
            Document Lifecycle Portal
          </div>
          <h1 className="mt-3 font-serif text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t("track.title")}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Provide your exact enrollment credentials as registered with the Examination Cell to view verified stages.
          </p>
        </div>

        {/* Verification Lookup Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookup(form);
          }}
          className="mt-6 rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8"
        >
          <div className="grid gap-5 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor="enrollment_no" className="text-xs font-semibold text-foreground">
                {t("track.field.enrollmentNo")} *
              </Label>
              <Input
                id="enrollment_no"
                placeholder="e.g. 2100100"
                value={form.enrollment_no}
                onChange={(e) => setForm({ ...form, enrollment_no: e.target.value })}
                required
                className="h-10 rounded-lg border-input bg-background focus:ring-2 focus:ring-amber-500/30"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="roll_no" className="text-xs font-semibold text-foreground">
                {t("track.field.rollNo")} *
              </Label>
              <Input
                id="roll_no"
                placeholder="e.g. 210101"
                value={form.roll_no}
                onChange={(e) => setForm({ ...form, roll_no: e.target.value })}
                required
                className="h-10 rounded-lg border-input bg-background focus:ring-2 focus:ring-amber-500/30"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="dob" className="text-xs font-semibold text-foreground">
                {t("track.field.dob")} *
              </Label>
              <Input
                id="dob"
                type="date"
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
                required
                className="h-10 rounded-lg border-input bg-background focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
          </div>

          <div className="mt-6">{captcha.field}</div>

          <div className="mt-6">
            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-xl bg-amber-600 text-sm font-bold text-white shadow-md transition-all hover:bg-amber-500 hover:shadow-lg active:scale-[0.99] disabled:opacity-50"
            >
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Querying Records...
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  {t("track.check")}
                  <span aria-hidden="true">→</span>
                </span>
              )}
            </Button>
          </div>
        </form>

        {error && searched && (
          <div className="mt-6 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive flex items-center gap-2">
            <span className="font-bold">Notice:</span> {error}
          </div>
        )}

        <PaymentBanner
          flag={search.payment}
          request={requests.find((r) => r.tracking_code === search.t?.toUpperCase())}
          pollExhausted={pollExhausted}
        />

        {/* Search Results */}
        {requests.length > 0 && (
          <div className="mt-12 space-y-6">
            <div className="flex items-center gap-3">
              <span className="h-2 w-2 rounded-full bg-amber-600" />
              <h2 className="text-xs font-bold uppercase tracking-[0.22em] text-muted-foreground">
                {t("track.selectRequest")} ({requests.length})
              </h2>
            </div>

            {requests.map((r) => (
              <StatusView key={r.id} r={r} knownDob={form.dob} />
            ))}
          </div>
        )}
      </main>

      {/* Academic Footer */}
      <footer className="mt-16 border-t border-border bg-card py-8">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-4 px-6 text-center sm:flex-row sm:text-left">
          <div className="flex items-center gap-2.5">
            <img src="/OIP.webp" alt="KMCLU Crest" className="h-7 w-7 object-contain opacity-80" />
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-foreground">
              {t("brand.kmclu")}
            </p>
          </div>
          <p className="text-[11px] text-muted-foreground">
            © {new Date().getFullYear()} Examination & Clearance Control Cell. All Rights Reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}

function StatusView({ r, knownDob }: { r: DegreeRequest; knownDob?: string }) {
  const t = useT();
  const [dob, setDob] = useState(knownDob ?? "");
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const deniedStageLabel = r.denied_stage ? t(`stage.${r.denied_stage}`) : "";

  async function startPayment() {
    setPayBusy(true);
    setPayError(null);
    try {
      const res = await initiatePayment(r.id, r.tracking_code);
      if (!res.ok) {
        setPayError(res.error);
        return;
      }
      window.location.href = res.checkoutUrl;
    } finally {
      setPayBusy(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border/80 bg-card p-6 shadow-xs transition-all hover:border-amber-400/40 hover:shadow-md sm:p-7 space-y-6">
      {/* Top Request Summary */}
      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-start sm:justify-between border-b border-border/60 pb-6">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
            {t("track.service")}
          </span>
          <h3 className="mt-1 font-serif text-xl font-bold text-foreground">
            {t(`service.${r.service_code}`)}
          </h3>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-foreground">
            <span>{r.full_name}</span>
            <span className="text-slate-300">•</span>
            <span className="text-muted-foreground">{t(`course.${r.course_code}`)}</span>
          </div>

          <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
            <span className="rounded bg-slate-100 px-2 py-0.5">
              {t("track.enrollment")}: <strong className="text-slate-800 font-semibold">{r.enrollment_no}</strong>
            </span>
            <span className="rounded bg-slate-100 px-2 py-0.5">
              {t("track.roll")}: <strong className="text-slate-800 font-semibold">{r.roll_no}</strong>
            </span>
            <span className="rounded bg-amber-50 text-amber-900 border border-amber-200/60 px-2 py-0.5 font-mono font-medium">
              Code: {r.tracking_code}
            </span>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">
              {t("track.fee")}: {r.fee === 0 ? t("common.free") : `₹${r.fee}`}
            </span>
          </div>
        </div>

        <StatusBadge status={r.status} />
      </div>

      {/* Uploaded Documents */}
      {r.documents.length > 0 && (
        <div className="rounded-xl border border-border/60 bg-slate-50/60 p-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t("track.docs")}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {r.documents.map((d) => (
              <span
                key={d.doc_type}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 shadow-2xs"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                <span className="font-medium">{t(`doc.${d.doc_type}`)}</span>
                <span className="text-muted-foreground text-[11px]">({d.name})</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Denied Action Banner */}
      {r.status === "denied" && (
        <div className="rounded-xl border border-rose-300/60 bg-rose-50/80 p-4 text-sm">
          <div className="font-bold text-rose-800">
            {t("track.deniedAt", { stage: deniedStageLabel })}
          </div>
          <p className="mt-1 text-rose-950 font-medium">{tReason(t, r.denial_reason)}</p>
          <p className="mt-2 text-xs text-rose-700">
            {t("track.visitOffice", { stage: deniedStageLabel })}
          </p>
        </div>
      )}

      {/* Action Required: Payment */}
      {r.status === "pending" && r.current_stage === "payment" && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-5 text-sm shadow-2xs">
          <div className="flex items-center gap-2 font-bold text-amber-900">
            <span className="h-2 w-2 rounded-full bg-amber-600 animate-ping" />
            {t("track.pay.title")}
          </div>
          <p className="mt-1 text-xs text-amber-950">{t("track.pay.desc")}</p>
          <div className="mt-3 font-serif text-2xl font-bold text-amber-900">
            {r.fee === 0 ? t("common.free") : `₹${r.fee}`}
          </div>
          <div className="mt-4">
            <Button
              disabled={payBusy}
              onClick={() => void startPayment()}
              className="bg-amber-600 hover:bg-amber-500 text-white font-semibold shadow-sm"
            >
              {payBusy ? "Starting Gateway…" : t("track.pay.button")}
            </Button>
          </div>
          {payError && <p className="mt-2 text-xs font-semibold text-rose-600">{payError}</p>}
        </div>
      )}

      {/* Action Required: Certificate Download */}
      {r.status === "approved" && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-5 text-sm shadow-2xs">
          <div className="font-bold text-emerald-900">{t("track.ready.generic")}</div>
          {r.certificate_serial && <div className="mt-1 text-xs text-emerald-900">Serial: {r.certificate_serial}</div>}
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div className="grid gap-1">
              <Label htmlFor={`dob-${r.id}`} className="text-xs text-emerald-900">
                {t("track.field.dob")} *
              </Label>
              <Input id={`dob-${r.id}`} type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="h-9 w-44 bg-white" />
            </div>
            {dob ? (
              <a
                href={certificateDownloadUrl(r.id, r.tracking_code, dob)}
                className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-4"
              >
                <span aria-hidden="true">↓</span> {t("track.download.generic")}
              </a>
            ) : (
              <span className="text-xs text-emerald-900">Enter your date of birth to download.</span>
            )}
          </div>
        </div>
      )}

      {/* Fee receipts */}
      {(r.payments ?? []).filter((p) => p.receipt_no).length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 text-sm">
          <div className="font-semibold">Fee receipts</div>
          <ul className="mt-2 space-y-1">
            {(r.payments ?? []).filter((p) => p.receipt_no).map((p) => (
              <li key={p.order_id}>
                <a href={degreeReceiptUrl(p.order_id, r.tracking_code)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                  {p.receipt_no}
                </a>{" "}
                · ₹{p.amount.toLocaleString("en-IN")}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Interactive Verification Pipeline Tracker */}
      <div>
        <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
          {t("track.stages")}
        </h4>
        <div className="grid gap-2">
          {r.stages.map((stage) => {
            const state = stageState(stage, r);
            return (
              <div
                key={stage}
                className={`flex items-center justify-between rounded-xl border p-3.5 text-xs transition-colors ${stageBoxStyle(
                  state,
                )}`}
              >
                <div className="flex items-center gap-3">
                  <span className={`h-2.5 w-2.5 rounded-full ${stageDotStyle(state)}`} />
                  <span className="font-medium">{t(`stage.${stage}`)}</span>
                </div>
                <span className={`font-semibold uppercase tracking-wider text-[11px] ${stateColor(state)}`}>
                  {t(`track.state.${state}`)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Activity Log / History */}
      {r.history.length > 0 && (
        <div className="border-t border-border/60 pt-5">
          <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
            {t("track.activity")}
          </h4>
          <ul className="space-y-2.5">
            {r.history.map((h, i) => (
              <li
                key={i}
                className="rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center justify-between text-foreground">
                  <span className="font-semibold text-slate-800">
                    {t(`stage.${h.stage}`)} — {t(`track.action.${h.action}`)}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(h.created_at).toLocaleString()}
                  </span>
                </div>
                {h.reason && (
                  <div className="mt-1 text-muted-foreground font-medium">{tReason(t, h.reason)}</div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function stageState(stage: string, r: DegreeRequest) {
  const order = r.stages as string[];
  const idx = order.indexOf(stage);
  const curIdx = order.indexOf(r.current_stage);
  if (r.status === "approved") return "approved";
  if (r.status === "denied") {
    if (stage === r.denied_stage) return "denied";
    if (idx < order.indexOf(r.denied_stage ?? "")) return "approved";
    return "pending";
  }
  if (idx < curIdx) return "approved";
  if (idx === curIdx) return "current";
  return "pending";
}

function stageBoxStyle(state: string) {
  switch (state) {
    case "approved":
      return "border-emerald-200 bg-emerald-50/40 text-emerald-950";
    case "current":
      return "border-amber-300 bg-amber-50/50 text-amber-950 ring-1 ring-amber-300/50";
    case "denied":
      return "border-rose-200 bg-rose-50/50 text-rose-950";
    default:
      return "border-slate-100 bg-slate-50/40 text-slate-600";
  }
}

function stageDotStyle(state: string) {
  switch (state) {
    case "approved":
      return "bg-emerald-500";
    case "current":
      return "bg-amber-500 animate-pulse";
    case "denied":
      return "bg-rose-500";
    default:
      return "bg-slate-300";
  }
}

function stateColor(s: string) {
  return (
    {
      approved: "text-emerald-700",
      current: "text-amber-800",
      pending: "text-muted-foreground",
      denied: "text-rose-700",
    }[s] ?? ""
  );
}

function PaymentBanner({
  flag,
  request,
  pollExhausted,
}: {
  flag?: "success" | "failed";
  request?: DegreeRequest;
  pollExhausted: boolean;
}) {
  if (!flag || !request) return null;

  if (flag === "failed") {
    return (
      <div className="mt-6 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 shadow-2xs">
        <div className="font-bold text-rose-800">Payment Failed</div>
        <p className="mt-1 text-xs text-rose-900/90 leading-relaxed">
          Your transaction could not be completed. Your request remains on standby at the payment verification stage.
          If funds were debited, please contact the controller desk with tracking code:{" "}
          <strong className="font-mono">{request.tracking_code}</strong>.
        </p>
      </div>
    );
  }

  if (request.current_stage !== "payment") {
    return (
      <div className="mt-6 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 shadow-2xs">
        <div className="font-bold text-emerald-800">✓ Payment Confirmed</div>
        <p className="mt-1 text-xs text-emerald-900/90 leading-relaxed">
          Your payment was confirmed and your application has officially progressed to subsequent departmental reviews.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 shadow-2xs">
      <div className="font-bold text-amber-800">
        {pollExhausted ? "Awaiting Gateway Confirmation" : "Confirming Transaction with Bank…"}
      </div>
      <p className="mt-1 text-xs text-amber-900/90 leading-relaxed">
        {pollExhausted
          ? `We are awaiting the final acknowledgment webhook. Refresh in a moment or visit the finance window with tracking code: ${request.tracking_code}.`
          : "Syncing confirmation tokens from the merchant gateway. Please hold..."}
      </p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const t = useT();
  const styles: Record<string, string> = {
    pending: "border-amber-300/80 bg-amber-50 text-amber-800",
    approved: "border-emerald-300/80 bg-emerald-50 text-emerald-800",
    denied: "border-rose-300/80 bg-rose-50 text-rose-800",
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider shadow-2xs ${
        styles[status] ?? "border-border bg-muted text-foreground"
      }`}
    >
      {t(`track.status.${status}`)}
    </span>
  );
}