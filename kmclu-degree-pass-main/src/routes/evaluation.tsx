import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { useI18n } from "@/lib/i18n";
import { formatDateIN, useEvalT } from "@/lib/evaluation-i18n";
import {
  applyForChallenge,
  applyForCopy,
  currentStudent,
  getEvalConfig,
  listEligiblePapers,
  listMyEvalRequests,
  requestOtp,
  startEvalPayment,
  studentCopyUrl,
  studentLogout,
  verifyStudentLogin,
  type EligiblePaper,
  type EvalConfig,
  type EvalRequest,
  type EvalStatus,
  type StudentProfile,
} from "@/lib/evaluation-api";
import { Button } from "@/components/ui/button";
import { useCaptcha } from "@/components/captcha";
import { evaluationReceiptUrl } from "@/lib/security-api";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const searchSchema = z.object({
  payment: z.enum(["success", "failed"]).optional().catch(undefined),
});

export const Route = createFileRoute("/evaluation")({
  head: () => ({
    meta: [
      { title: "Answer-sheet copy & challenge evaluation — KMCLU" },
      { name: "description", content: "Apply for a copy of your answer sheet and for challenge evaluation at KMCLU." },
    ],
  }),
  validateSearch: searchSchema,
  component: EvaluationPage,
});

const STATUS_STYLE: Record<EvalStatus, string> = {
  payment_due: "bg-amber-100 text-amber-900 border-amber-300",
  paid: "bg-sky-100 text-sky-900 border-sky-300",
  confirmed: "bg-sky-100 text-sky-900 border-sky-300",
  copy_shared: "bg-emerald-100 text-emerald-900 border-emerald-300",
  challenge_confirmed: "bg-emerald-100 text-emerald-900 border-emerald-300",
  rejected: "bg-red-100 text-red-900 border-red-300",
};

function EvaluationPage() {
  const t = useEvalT();
  const { lang } = useI18n();
  const search = Route.useSearch();

  const [config, setConfig] = useState<EvalConfig | null>(null);
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void Promise.all([getEvalConfig(), currentStudent()]).then(([cfg, s]) => {
      if (cfg.ok) setConfig(cfg.data);
      setStudent(s);
      setReady(true);
    });
  }, []);

  return (
    <div className="min-h-screen bg-slate-50/50 text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md shadow-xs">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-3.5">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <span aria-hidden="true">←</span> {lang === "hi" ? "वापस" : "Back"}
          </Link>
          <div className="flex items-center gap-3">
            <img src="/OIP.webp" alt="KMCLU Crest" className="h-10 w-10 object-contain" />
            {student && (
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await studentLogout();
                  setStudent(null);
                }}
              >
                {t("ev.logout")}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8">
          <h1 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">{t("ev.title")}</h1>
          {config && (
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t("ev.intro", { copyFee: config.copy_fee, challengeFee: config.challenge_fee })}
            </p>
          )}
        </div>

        {search.payment && (
          <div
            role="status"
            className={`mt-6 rounded-xl border p-4 text-sm ${
              search.payment === "success" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900"
            }`}
          >
            {search.payment === "success" ? t("ev.payment.success") : t("ev.payment.failed")}
          </div>
        )}

        {!ready ? null : !student ? (
          config && !config.enabled ? (
            <Notice text={t("ev.closed")} />
          ) : (
            <LoginCard mode={config?.login_mode ?? "otp"} onLoggedIn={setStudent} />
          )
        ) : (
          <Dashboard student={student} config={config} />
        )}
      </main>
    </div>
  );
}

function Notice({ text }: { text: string }) {
  return <div className="mt-6 rounded-2xl border border-border/80 bg-card p-6 text-sm text-muted-foreground">{text}</div>;
}

// -----------------------------------------------------------------------------
// Login
// -----------------------------------------------------------------------------

function LoginCard({ mode, onLoggedIn }: { mode: "otp" | "dob"; onLoggedIn: (s: StudentProfile) => void }) {
  const t = useEvalT();
  const captcha = useCaptcha();
  const [enrollment, setEnrollment] = useState("");
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [dob, setDob] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function sendOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await requestOtp(enrollment.trim(), { headers: captcha.headers() });
    captcha.reset();
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setOtpSentTo(res.data.phone_masked);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await verifyStudentLogin(
      mode === "otp" ? { enrollment_no: enrollment.trim(), otp: otp.trim() } : { enrollment_no: enrollment.trim(), dob },
      { headers: captcha.headers() },
    );
    captcha.reset();
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onLoggedIn(res.data);
  }

  const showSecondStep = mode === "dob" || otpSentTo !== null;

  return (
    <form
      onSubmit={showSecondStep ? verify : sendOtp}
      className="mt-6 max-w-md rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8"
      aria-labelledby="ev-login-title"
    >
      <h2 id="ev-login-title" className="text-lg font-semibold">
        {t("ev.login.title")}
      </h2>

      <div className="mt-4 grid gap-1.5">
        <Label htmlFor="ev-enrollment">{t("ev.login.enrollment")} *</Label>
        <Input
          id="ev-enrollment"
          value={enrollment}
          onChange={(e) => setEnrollment(e.target.value)}
          required
          autoComplete="username"
          disabled={mode === "otp" && otpSentTo !== null}
          aria-describedby={error ? "ev-login-error" : undefined}
        />
      </div>

      {mode === "dob" && (
        <div className="mt-4 grid gap-1.5">
          <Label htmlFor="ev-dob">{t("ev.login.dob")} *</Label>
          <Input id="ev-dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} required />
        </div>
      )}

      {mode === "otp" && otpSentTo && (
        <>
          <p className="mt-4 text-sm text-muted-foreground">{t("ev.login.otpSent", { phone: otpSentTo })}</p>
          <div className="mt-3 grid gap-1.5">
            <Label htmlFor="ev-otp">{t("ev.login.otp")} *</Label>
            <Input
              id="ev-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              required
            />
          </div>
        </>
      )}

      {(mode === "dob" || !otpSentTo) && <div className="mt-4">{captcha.field}</div>}

      {error && (
        <p id="ev-login-error" role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>
          {showSecondStep ? t("ev.login.submit") : t("ev.login.sendOtp")}
        </Button>
        {mode === "otp" && otpSentTo && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setOtpSentTo(null);
              setOtp("");
              setError("");
            }}
          >
            {t("ev.login.changeNumber")}
          </Button>
        )}
      </div>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Dashboard
// -----------------------------------------------------------------------------

function Dashboard({ student, config }: { student: StudentProfile; config: EvalConfig | null }) {
  const t = useEvalT();
  const { lang } = useI18n();
  const [papers, setPapers] = useState<EligiblePaper[]>([]);
  const [mine, setMine] = useState<EvalRequest[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [p, m] = await Promise.all([listEligiblePapers(), listMyEvalRequests()]);
    if (p.ok) setPapers(p.data);
    if (m.ok) setMine(m.data);
    if (!p.ok) setError(p.error);
    else if (!m.ok) setError(m.error);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function pay(id: string) {
    setBusyId(id);
    setError("");
    const res = await startEvalPayment(id);
    setBusyId(null);
    if (!res.ok) return setError(res.error);
    window.location.href = res.data;
  }

  async function apply(paper: EligiblePaper) {
    if (!window.confirm(t("ev.papers.confirm", { paper: `${paper.paper_code} — ${paper.subject_name}`, fee: paper.fee }))) return;
    setBusyId(paper.id);
    setError("");
    const res = await applyForCopy(paper.id);
    if (!res.ok) {
      setBusyId(null);
      return setError(res.error);
    }
    await pay(res.data.id); // go straight to payment
  }

  async function challenge(r: EvalRequest) {
    const fee = config?.challenge_fee ?? 1000;
    if (!window.confirm(t("ev.challenge.confirm", { paper: `${r.paper_code} — ${r.subject_name}`, fee }))) return;
    setBusyId(r.id);
    setError("");
    const res = await applyForChallenge(r.id);
    if (!res.ok) {
      setBusyId(null);
      return setError(res.error);
    }
    await pay(res.data.id);
  }

  return (
    <>
      <p className="mt-6 text-sm text-muted-foreground">
        {t("ev.welcome", { name: student.full_name })} · {student.enrollment_no} · {student.course_name}
      </p>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      {config && !config.enabled ? (
        <Notice text={t("ev.closed")} />
      ) : (
        <section aria-labelledby="ev-papers" className="mt-6 rounded-2xl border border-border/80 bg-card p-6 shadow-xs">
          <h2 id="ev-papers" className="text-lg font-semibold">
            {t("ev.papers.title")}
          </h2>
          {papers.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">{t("ev.papers.none", { days: config?.copy_window_days ?? 30 })}</p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {papers.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">
                      {p.paper_code} — {p.subject_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {p.session} · Sem {p.semester} · {t("ev.papers.applyBy", { date: formatDateIN(p.apply_by, lang) })}
                    </p>
                  </div>
                  {p.already_applied ? (
                    <span className="text-xs font-medium text-muted-foreground">{t("ev.papers.applied")}</span>
                  ) : (
                    <Button size="sm" disabled={busyId !== null} onClick={() => void apply(p)}>
                      {t("ev.papers.apply", { fee: p.fee })}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="ev-mine" className="mt-6 rounded-2xl border border-border/80 bg-card p-6 shadow-xs">
        <h2 id="ev-mine" className="text-lg font-semibold">
          {t("ev.my.title")}
        </h2>
        {mine.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("ev.my.none")}</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-3">{t("ev.col.tracking")}</th>
                  <th scope="col" className="py-2 pr-3">{t("ev.col.paper")}</th>
                  <th scope="col" className="py-2 pr-3">{t("ev.col.type")}</th>
                  <th scope="col" className="py-2 pr-3">{t("ev.col.status")}</th>
                  <th scope="col" className="py-2">{t("ev.col.action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {mine.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-3 pr-3 font-mono text-xs">{r.tracking_code}</td>
                    <td className="py-3 pr-3">
                      {r.paper_code}
                      <div className="text-xs text-muted-foreground">{r.subject_name}</div>
                    </td>
                    <td className="py-3 pr-3">{t(r.type === "copy" ? "ev.type.copy" : "ev.type.challenge")}</td>
                    <td className="py-3 pr-3">
                      <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status]}`}>
                        {t(`ev.status.${r.status}` as Parameters<typeof t>[0])}
                      </span>
                      {r.status === "rejected" && r.reject_reason && (
                        <div className="mt-1 text-xs text-red-800">{t("ev.rejected", { reason: r.reject_reason })}</div>
                      )}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-col items-start gap-2">
                        {r.status === "payment_due" && (
                          <Button size="sm" disabled={busyId !== null} onClick={() => void pay(r.id)}>
                            {t("ev.pay", { fee: r.fee })}
                          </Button>
                        )}
                        {r.receipt_no && (
                          <a
                            href={evaluationReceiptUrl(r.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-muted-foreground underline underline-offset-4"
                          >
                            Receipt {r.receipt_no}
                          </a>
                        )}
                        {r.can_view_copy && (
                          <a
                            href={studentCopyUrl(r.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-medium text-primary underline underline-offset-4"
                          >
                            {t("ev.viewCopy")}
                          </a>
                        )}
                        {r.can_challenge && (
                          <>
                            <Button size="sm" variant="outline" disabled={busyId !== null} onClick={() => void challenge(r)}>
                              {t("ev.challenge", { fee: config?.challenge_fee ?? 1000 })}
                            </Button>
                            {r.challenge_apply_by && (
                              <span className="text-xs text-muted-foreground">
                                {t("ev.challenge.applyBy", { date: formatDateIN(r.challenge_apply_by, lang) })}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
