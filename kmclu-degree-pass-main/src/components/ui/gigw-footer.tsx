import { Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";

// Set VITE_LAST_UPDATED=YYYY-MM-DD in .env on each content release.
const LAST_UPDATED = (import.meta.env.VITE_LAST_UPDATED as string | undefined) ?? "2026-12-23";

const POLICY_LINKS = [
  { to: "/terms", en: "Terms & Conditions", hi: "नियम एवं शर्तें" },
  { to: "/privacy", en: "Privacy Policy", hi: "गोपनीयता नीति" },
  { to: "/copyright", en: "Copyright Policy", hi: "कॉपीराइट नीति" },
  { to: "/hyperlinking", en: "Hyperlinking Policy", hi: "हाइपरलिंकिंग नीति" },
  { to: "/disclaimer", en: "Disclaimer", hi: "अस्वीकरण" },
  { to: "/accessibility", en: "Accessibility Statement", hi: "सुगम्यता विवरण" },
  { to: "/grievance", en: "Grievance Redressal", hi: "शिकायत निवारण" },
] as const;

const HELP_LINKS = [
  { to: "/help", en: "Help & FAQ", hi: "सहायता एवं प्रश्नोत्तर" },
  { to: "/contact", en: "Contact Us", hi: "संपर्क करें" },
  { to: "/feedback", en: "Feedback", hi: "प्रतिक्रिया" },
  { to: "/sitemap", en: "Sitemap", hi: "साइटमैप" },
  { to: "/screen-reader", en: "Screen Reader Access", hi: "स्क्रीन रीडर सुविधा" },
  { to: "/archival", en: "Content Archival Policy", hi: "सामग्री संग्रह नीति" },
] as const;

export function GigwFooter() {
  const { lang } = useI18n();
  const label = (l: { en: string; hi: string }) => (lang === "hi" ? l.hi : l.en);
  const updated = new Date(`${LAST_UPDATED}T00:00:00+05:30`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

  return (
    <footer className="mt-20 border-t border-border bg-slate-900 text-slate-300">
      <div className="mx-auto max-w-6xl space-y-3 border-b border-slate-800 px-6 py-8">
        <nav
          aria-label={lang === "hi" ? "अनिवार्य सरकारी नीतियाँ" : "Mandatory Government Disclosures"}
          className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-400"
        >
          {POLICY_LINKS.map((l) => (
            <Link key={l.to} to={l.to} className="hover:text-amber-400">
              {label(l)}
            </Link>
          ))}
        </nav>
        <nav
          aria-label={lang === "hi" ? "सहायता" : "Help"}
          className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500"
        >
          {HELP_LINKS.map((l) => (
            <Link key={l.to} to={l.to} className="hover:text-amber-400">
              {label(l)}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-center text-xs text-slate-400 sm:flex-row sm:text-left">
        <div className="flex items-center gap-3">
          <img src="/OIP.webp" alt="Khwaja Moinuddin Chishti Language University Seal" className="h-10 w-10 object-contain brightness-90" />
          <div>
            <p className="font-semibold uppercase tracking-wider text-slate-200">Khwaja Moinuddin Chishti Language University, Lucknow</p>
            <p className="mt-0.5 text-slate-400">A State University established under UP State Universities Act | NAAC Accredited</p>
          </div>
        </div>

        <div className="space-y-1 text-right sm:text-right">
          <p>
            {lang === "hi" ? "पोर्टल सामग्री प्रबंधन:" : "Portal Content Managed by"} <strong>Controller of Examination Desk, KMCLU</strong>
          </p>
          <p className="text-[11px] text-slate-500">
            {lang === "hi" ? "अंतिम अद्यतन:" : "Page last updated on:"} <strong>{updated}</strong>
          </p>
        </div>
      </div>
    </footer>
  );
}
