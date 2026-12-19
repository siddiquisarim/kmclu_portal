import { Link } from "@tanstack/react-router";

export function GigwFooter() {
  const lastUpdated = "09 October 2026";

  return (
    <footer className="mt-20 border-t border-border bg-slate-900 text-slate-300">
      {/* Mandatory GIGW Policies Links */}
      <div className="mx-auto max-w-6xl px-6 py-8 border-b border-slate-800">
        <nav
          aria-label="Mandatory Government Disclosures"
          className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-400"
        >
          <Link to="/" className="hover:text-amber-400">Terms & Conditions</Link>
          <span aria-hidden>|</span>
          <Link to="/" className="hover:text-amber-400">Privacy Policy</Link>
          <span aria-hidden>|</span>
          <Link to="/" className="hover:text-amber-400">Copyright Policy</Link>
          <span aria-hidden>|</span>
          <Link to="/" className="hover:text-amber-400">Hyperlinking Policy</Link>
          <span aria-hidden>|</span>
          <Link to="/" className="hover:text-amber-400">Disclaimer</Link>
          <span aria-hidden>|</span>
          <Link to="/" className="hover:text-amber-400">Accessibility Statement</Link>
          <span aria-hidden>|</span>
          <Link to="/" className="hover:text-amber-400">Grievance Redressal</Link>
        </nav>
      </div>

      {/* University & Nodal Details */}
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 sm:flex-row text-center sm:text-left text-xs text-slate-400">
        <div className="flex items-center gap-3">
          <img
            src="/OIP.webp"
            alt="Khwaja Moinuddin Chishti Language University Seal"
            className="h-10 w-10 object-contain brightness-90"
          />
          <div>
            <p className="font-semibold text-slate-200 uppercase tracking-wider">
              Khwaja Moinuddin Chishti Language University, Lucknow
            </p>
            <p className="mt-0.5 text-slate-400">
              A State University established under UP State Universities Act | NAAC Accredited
            </p>
          </div>
        </div>

        <div className="text-right sm:text-right space-y-1">
          <p>
            Portal Content Managed by <strong>Controller of Examination Desk, KMCLU</strong>
          </p>
          <p className="text-[11px] text-slate-500">
            Page last updated on: <strong>{lastUpdated}</strong>
          </p>
        </div>
      </div>
    </footer>
  );
}