import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

/** Shared frame for secondary pages (policies, login, account, verification). */
export function SimplePage({ title, children, width = "max-w-3xl" }: { title: string; children: ReactNode; width?: string }) {
  const { lang } = useI18n();
  return (
    <div className="min-h-screen bg-slate-50/50 text-foreground">
      <header className="border-b border-border/80 bg-background/90">
        <div className={`mx-auto flex ${width} items-center justify-between px-6 py-3.5`}>
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <span aria-hidden="true">←</span> {lang === "hi" ? "मुखपृष्ठ" : "Home"}
          </Link>
          <img src="/OIP.webp" alt="KMCLU crest" className="h-10 w-10 object-contain" />
        </div>
      </header>
      <div className={`mx-auto ${width} px-6 py-10`}>
        <h1 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8 ${className}`}>{children}</section>;
}
