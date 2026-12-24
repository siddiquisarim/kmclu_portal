import { createFileRoute, Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import { SERVICES, resolveStages, type Service } from "@/lib/store";
import { EvaluationHomeCard } from "@/components/evaluation-home-card";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KMCLU — Document & Degree Request Portal" },
      {
        name: "description",
        content:
          "Apply for degrees, certificates, transcripts, duplicates and corrections at KMCLU and track every verification stage.",
      },
      { property: "og:title", content: "KMCLU — Document & Degree Request Portal" },
      {
        property: "og:description",
        content: "Apply for degrees, certificates, transcripts and corrections at KMCLU.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const t = useT();
  const groups: { key: "certificates" | "corrections"; items: Service[] }[] = [
    { key: "certificates", items: SERVICES.filter((s) => s.group === "certificates") },
    { key: "corrections", items: SERVICES.filter((s) => s.group === "corrections") },
  ];

  const clearanceWorkflow = [
    { key: "hod", label: t("stage.hod") },
    { key: "library", label: t("stage.library") },
    { key: "proctor", label: t("stage.proctor") },
    { key: "payment", label: t("stage.payment") },
    { key: "finance", label: t("stage.finance") },
    { key: "coe", label: t("stage.coe") },
  ] as const;

  return (
    <div className="text-foreground">
      {/* Institutional Main Header */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md shadow-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-3.5">
            <img
              src="/OIP.webp"
              alt="Khwaja Moinuddin Chishti Language University Seal"
              className="h-12 w-12 object-contain"
            />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">
                {t("brand.kmclu")}
              </p>
              <h1 className="font-serif text-lg font-bold leading-tight tracking-tight text-foreground">
                {t("brand.portal")}
              </h1>
            </div>
          </div>

          <nav className="flex items-center gap-3" aria-label="Quick Access">
            <Link
              to="/staff"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground shadow-2xs hover:border-border hover:bg-accent hover:text-foreground"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              {t("nav.staff")}
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Page Content */}
      <section className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
        {/* Academic Hero Section */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-8 sm:p-14 text-white shadow-xl ring-1 ring-white/10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-amber-500/10 blur-3xl"
          />

          <div className="relative z-10 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
              {t("brand.examCell")}
            </div>

            <h2 className="mt-5 font-serif text-3xl font-bold leading-[1.15] tracking-tight sm:text-5xl text-white">
              {t("home.title")}
            </h2>

            <p className="mt-5 text-base leading-relaxed text-slate-300 sm:text-lg">
              {t("home.intro")}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/request"
                className="inline-flex items-center gap-2.5 rounded-lg bg-amber-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-md transition-all hover:bg-amber-400 hover:shadow-lg"
              >
                {t("common.apply")}
                <span aria-hidden="true" className="font-bold">→</span>
              </Link>
              <Link
                to="/track"
                className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-6 py-3 text-sm font-medium text-white backdrop-blur-sm transition-all hover:bg-white/15 hover:border-white/40"
              >
                {t("home.track.title")}
              </Link>
            </div>
          </div>

          {/* Stepper Pipeline */}
          <div className="relative z-10 mt-12 border-t border-white/10 pt-8">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-300/80 mb-4">
              Standard Clearance Workflow
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {clearanceWorkflow.map((stage, idx) => (
                <div
                  key={stage.key}
                  className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs backdrop-blur-sm"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-xs font-bold text-amber-300">
                    {idx + 1}
                  </span>
                  <span className="truncate text-slate-200">{stage.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Action Cards Section */}
        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <Link
            to="/request"
            className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-border/80 bg-card p-8 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-amber-500/50"
          >
            <div>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-sm font-bold text-amber-700">
                01
              </span>
              <h3 className="mt-4 font-serif text-2xl font-bold tracking-tight text-foreground group-hover:text-amber-700 transition-colors">
                {t("home.new.title")}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {t("home.new.desc")}
              </p>
            </div>
            <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-amber-700">
              {t("common.apply")}
              <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
            </div>
          </Link>

          <Link
            to="/track"
            className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-border/80 bg-card p-8 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-slate-400"
          >
            <div>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-200 text-sm font-bold text-slate-800">
                02
              </span>
              <h3 className="mt-4 font-serif text-2xl font-bold tracking-tight text-foreground group-hover:text-slate-800 transition-colors">
                {t("home.track.title")}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {t("home.track.desc")}
              </p>
            </div>
            <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-slate-800">
              {t("home.track.title")}
              <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
            </div>
          </Link>
        </div>


        <EvaluationHomeCard />

        {/* Services Directory */}
        <div className="mt-20">
          <div className="border-b border-border pb-4">
            <h3 className="text-xs font-bold uppercase tracking-[0.25em] text-amber-700">
              {t("home.services.heading")}
            </h3>
            <p className="mt-2 font-serif text-2xl font-bold text-foreground sm:text-3xl">
              Available University Certificates & Clearances
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{t("home.services.desc")}</p>
            <p className="mt-1 text-xs text-amber-800 font-medium">{t("home.hostelNote")}</p>
          </div>

          {groups.map((g) => (
            <div key={g.key} className="mt-12">
              <div className="flex items-center gap-3">
                <span className="h-2 w-2 rounded-full bg-amber-600" />
                <h4 className="font-serif text-xl font-bold text-foreground">
                  {t(`home.group.${g.key}`)}
                </h4>
              </div>

              <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {g.items.map((s) => {
                  const feeText = s.fee_per_semester
                    ? `₹${s.fee_per_semester} ${t("common.perSemester")}`
                    : s.fee === 0
                      ? t("common.free")
                      : `₹${s.fee}`;
                  const route = resolveStages(s, s.optional_hostel);

                  return (
                    <li
                      key={s.code}
                      className="group flex flex-col justify-between rounded-xl border border-border/80 bg-card p-6 shadow-2xs transition-all hover:border-amber-400/60 hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <h5 className="font-serif text-base font-bold leading-snug text-foreground group-hover:text-amber-700 transition-colors">
                            {t(`service.${s.code}`)}
                          </h5>
                          <span className="shrink-0 rounded-md border border-amber-300/40 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                            {feeText}
                          </span>
                        </div>

                        <div className="mt-5 rounded-lg bg-slate-50 p-3 border border-slate-100">
                          <span className="block text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            {t("common.route")}
                          </span>
                          <p className="mt-1 text-xs font-medium leading-relaxed text-slate-700">
                            {route.map((st) => t(`stage.${st}`)).join(" → ")}
                            {s.optional_hostel ? " *" : ""}
                          </p>
                        </div>

                        <div className="mt-4">
                          <span className="block text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            {t("common.docsRequired")}
                          </span>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {s.documents.length === 0 ? (
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-muted-foreground">
                                {t("common.noDocs")}
                              </span>
                            ) : (
                              s.documents.map((d) => (
                                <span
                                  key={d}
                                  className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                                >
                                  {t(`doc.${d}`)}
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                      </div>

                      <Link
                        to="/request"
                        search={{ service: s.code }}
                        className="mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-background py-2 text-xs font-semibold text-foreground shadow-2xs hover:border-amber-500 hover:bg-amber-500/10 hover:text-amber-800"
                      >
                        {t("common.apply")}
                        <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                          →
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}