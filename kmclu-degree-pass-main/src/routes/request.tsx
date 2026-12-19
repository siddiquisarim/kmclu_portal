import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { z } from "zod";
import {
  createRequest,
  findPendingForService,
  serviceByCode,
  serviceFee,
  resolveStages,
  COURSES,
  SERVICES,
  type NewDocument,
  type DocType,
  type ServiceCode,
} from "@/lib/store";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const searchSchema = z.object({ service: z.string().optional() });

export const Route = createFileRoute("/request")({
  head: () => ({
    meta: [
      { title: "New Document Request — KMCLU" },
      {
        name: "description",
        content: "Apply for a degree, certificate, transcript or correction at KMCLU.",
      },
      { property: "og:title", content: "New Document Request — KMCLU" },
      {
        property: "og:description",
        content: "Apply for a degree, certificate, transcript or correction at KMCLU.",
      },
    ],
  }),
  validateSearch: searchSchema,
  component: RequestPage,
});

function RequestPage() {
  const t = useT();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serviceCode, setServiceCode] = useState<string>(
    search.service && serviceByCode(search.service) ? search.service : "",
  );
  const [hostel, setHostel] = useState(false);
  const [semesters, setSemesters] = useState(1);
  const [docs, setDocs] = useState<Record<string, File>>({});

  const service = useMemo(() => serviceByCode(serviceCode), [serviceCode]);
  const fee = service ? serviceFee(service, semesters) : 0;
  const stages = service ? resolveStages(service, hostel) : [];

  function onDocPick(doc_type: DocType, file: File | null) {
    setDocs((d) => {
      const next = { ...d };
      if (file) next[doc_type] = file;
      else delete next[doc_type];
      return next;
    });
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!service) {
      setError(t("request.err.required"));
      return;
    }
    const f = new FormData(e.currentTarget);
    const payload = {
      service_code: service.code as ServiceCode,
      enrollment_no: String(f.get("enrollment_no") || "").trim(),
      roll_no: String(f.get("roll_no") || "").trim(),
      dob: String(f.get("dob") || ""),
      full_name: String(f.get("full_name") || "").trim(),
      course_code: String(f.get("course_code") || ""),
      email: String(f.get("email") || "").trim(),
      phone: String(f.get("phone") || "").trim(),
      hostel_resident: service.optional_hostel ? hostel : false,
      semesters: service.fee_per_semester ? semesters : undefined,
    };
    if (
      !payload.enrollment_no ||
      !payload.roll_no ||
      !payload.dob ||
      !payload.full_name ||
      !payload.course_code
    ) {
      setError(t("request.err.required"));
      return;
    }
    const missing = service.documents.filter((d) => !docs[d]);
    if (missing.length > 0) {
      setError(t("request.err.docs"));
      return;
    }

    setSubmitting(true);
    try {
      const existing = await findPendingForService(
        payload.enrollment_no,
        payload.roll_no,
        payload.dob,
        service.code,
      );
      if (existing) {
        setError(t("request.err.duplicate"));
        return;
      }
      const documents: NewDocument[] = Object.entries(docs).map(([doc_type, file]) => ({
        doc_type: doc_type as DocType,
        file,
      }));
      const res = await createRequest(payload, documents);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      navigate({
        to: "/track",
        search: { e: payload.enrollment_no, r: payload.roll_no, d: payload.dob },
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50/50 text-foreground selection:bg-amber-100 selection:text-amber-900">
      {/* Top Banner Notice */}
      <div className="bg-slate-900 px-4 py-2 text-center text-xs tracking-wider text-slate-300 border-b border-white/10">
        <span className="inline-block rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-amber-300 mr-2">
          Official
        </span>
        Ensure all credentials correspond with your original University Registration Card.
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
                {t("brand.examCell")}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Form Content */}
      <main className="mx-auto max-w-3xl px-6 py-10 sm:py-14">
        {/* Academic Page Heading Card */}
        <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-800">
            Form Ref: E-CELL/{new Date().getFullYear()}
          </div>
          <h1 className="mt-3 font-serif text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t("request.title")}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {t("request.intro")}
          </p>
        </div>

        <form onSubmit={onSubmit} className="mt-8 space-y-8">
          {/* Section 1: Service Selection */}
          <section className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-700">
                1
              </span>
              <h2 className="font-serif text-base font-bold text-foreground">
                Select Clearance or Document Service
              </h2>
            </div>

            <div className="mt-5 space-y-4">
              <div className="grid gap-1.5">
                <Label htmlFor="service" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("request.field.service")} *
                </Label>
                <select
                  id="service"
                  value={serviceCode}
                  onChange={(e) => {
                    setServiceCode(e.target.value);
                    setDocs({});
                    setHostel(false);
                    setSemesters(1);
                  }}
                  required
                  className="h-11 rounded-lg border border-input bg-background px-3.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                >
                  <option value="" disabled>
                    {t("request.field.servicePlaceholder")}
                  </option>
                  <optgroup label={t("home.group.certificates")}>
                    {SERVICES.filter((s) => s.group === "certificates").map((s) => (
                      <option key={s.code} value={s.code}>
                        {t(`service.${s.code}`)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t("home.group.corrections")}>
                    {SERVICES.filter((s) => s.group === "corrections").map((s) => (
                      <option key={s.code} value={s.code}>
                        {t(`service.${s.code}`)}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Service Details & Fee Callout */}
              {service && (
                <div className="rounded-xl border border-amber-300/40 bg-gradient-to-br from-amber-50/70 to-slate-50 p-5 shadow-2xs">
                  <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-amber-200/50 pb-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-900">
                      {t("request.payable")}
                    </span>
                    <span className="font-serif text-2xl font-extrabold text-amber-900">
                      {fee === 0 ? t("common.free") : `₹${fee}`}
                    </span>
                  </div>

                  <div className="mt-3">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                      {t("common.route")}
                    </span>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-800">
                      {stages.map((st, i) => (
                        <span key={st} className="inline-flex items-center gap-1.5">
                          {i > 0 && <span className="text-slate-400">→</span>}
                          <span className="rounded bg-white px-2 py-0.5 border border-slate-200 shadow-2xs">
                            {t(`stage.${st}`)}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Dynamic Service Modifiers */}
              <div className="grid gap-4 sm:grid-cols-2 pt-2">
                {service?.fee_per_semester && (
                  <div className="grid gap-1.5">
                    <Label htmlFor="semesters" className="text-xs font-semibold">
                      {t("request.field.semesters")}
                    </Label>
                    <Input
                      id="semesters"
                      type="number"
                      min={1}
                      max={12}
                      value={semesters}
                      onChange={(e) => setSemesters(Math.max(1, Number(e.target.value) || 1))}
                      className="h-10 rounded-lg"
                    />
                  </div>
                )}

                {service?.optional_hostel && (
                  <div className="flex items-center sm:col-span-2">
                    <label className="flex w-full items-center gap-3 rounded-lg border border-border/80 bg-slate-50/70 p-3.5 text-sm cursor-pointer hover:bg-slate-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={hostel}
                        onChange={(e) => setHostel(e.target.checked)}
                        className="h-4 w-4 rounded border-input text-amber-600 focus:ring-amber-500"
                      />
                      <span className="font-medium text-foreground">{t("request.field.hostel")}</span>
                    </label>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Section 2: Student Identification */}
          <section className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-700">
                2
              </span>
              <h2 className="font-serif text-base font-bold text-foreground">
                Student Academic Details
              </h2>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label={t("request.field.fullName")} name="full_name" required maxLength={120} />
              </div>

              <Field label={t("request.field.enrollmentNo")} name="enrollment_no" required maxLength={40} />
              <Field label={t("request.field.rollNo")} name="roll_no" required maxLength={40} />

              <Field label={t("request.field.dob")} name="dob" type="date" required />

              <div className="grid gap-1.5">
                <Label htmlFor="course_code" className="text-xs font-semibold text-foreground">
                  {t("request.field.course")} *
                </Label>
                <select
                  id="course_code"
                  name="course_code"
                  required
                  defaultValue=""
                  className="h-10 rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                >
                  <option value="" disabled>
                    {t("request.field.coursePlaceholder")}
                  </option>
                  {COURSES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {t(`course.${c.code}`)}
                    </option>
                  ))}
                </select>
              </div>

              <Field label={t("request.field.email")} name="email" type="email" maxLength={200} />
              <Field label={t("request.field.phone")} name="phone" maxLength={20} />
            </div>
          </section>

          {/* Section 3: Document Attachments */}
          {service && service.documents.length > 0 && (
            <section className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8">
              <div className="flex items-center gap-2 border-b border-border/60 pb-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-700">
                  3
                </span>
                <div>
                  <h2 className="font-serif text-base font-bold text-foreground">
                    {t("request.docs.heading")}
                  </h2>
                  <p className="text-xs text-muted-foreground">{t("request.docs.hint")}</p>
                </div>
              </div>

              <div className="mt-6 space-y-4">
                {service.documents.map((d) => (
                  <div
                    key={d}
                    className="rounded-xl border border-dashed border-border p-4 bg-slate-50/60 transition hover:bg-slate-50"
                  >
                    <Label htmlFor={`doc-${d}`} className="text-xs font-bold text-foreground block">
                      {t(`doc.${d}`)} <span className="text-destructive">*</span>
                    </Label>
                    <div className="mt-2 flex flex-col sm:flex-row sm:items-center gap-3">
                      <input
                        id={`doc-${d}`}
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => onDocPick(d, e.target.files?.[0] ?? null)}
                        className="text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-amber-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white file:transition hover:file:bg-amber-500 cursor-pointer"
                      />
                      {docs[d] && (
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 border border-emerald-200">
                          ✓ {docs[d].name}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Validation Alert */}
          {error && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive flex items-center gap-3">
              <span className="font-bold">Error:</span> {error}
            </div>
          )}

          {/* Submit Button */}
          <div className="pt-2">
            <Button
              type="submit"
              disabled={submitting}
              className="h-12 w-full rounded-xl bg-amber-600 text-sm font-bold text-white shadow-md transition-all hover:bg-amber-500 hover:shadow-lg active:scale-[0.99] disabled:opacity-50"
            >
              {submitting ? (
                <span className="inline-flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Processing Verification Request...
                </span>
              ) : (
                <span className="inline-flex items-center gap-2">
                  {t("request.submit")}
                  <span aria-hidden="true">→</span>
                </span>
              )}
            </Button>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              By submitting this form, you certify that all information submitted is accurate and matches university records.
            </p>
          </div>
        </form>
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

function Field(props: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={props.name} className="text-xs font-semibold text-foreground">
        {props.label} {props.required && <span className="text-amber-700">*</span>}
      </Label>
      <Input
        id={props.name}
        name={props.name}
        type={props.type ?? "text"}
        required={props.required}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        className="h-10 rounded-lg border-input bg-background focus:ring-2 focus:ring-amber-500/30"
      />
    </div>
  );
}