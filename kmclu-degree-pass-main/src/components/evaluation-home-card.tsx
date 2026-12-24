import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getEvalConfig, type EvalConfig } from "@/lib/evaluation-api";
import { useEvalT } from "@/lib/evaluation-i18n";

/**
 * Home-page card for the answer-sheet copy / challenge evaluation service.
 * Renders NOTHING while the admin has applications switched off, so the
 * service disappears from the list of services students can apply for.
 */
export function EvaluationHomeCard() {
  const t = useEvalT();
  const [config, setConfig] = useState<EvalConfig | null>(null);

  useEffect(() => {
    void getEvalConfig().then((r) => r.ok && setConfig(r.data));
  }, []);

  if (!config?.enabled) return null;

  return (
    <Link
      to="/evaluation"
      className="group mt-6 flex flex-col justify-between overflow-hidden rounded-xl border border-border/80 bg-card p-8 shadow-xs transition-all hover:-translate-y-0.5 hover:border-amber-500/50 hover:shadow-md"
    >
      <div>
        <h3 className="font-serif text-xl font-bold text-foreground">{t("ev.title")}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("ev.intro", { copyFee: config.copy_fee, challengeFee: config.challenge_fee })}
        </p>
      </div>
      <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-amber-700">
        {t("ev.home.cta")}
        <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
      </span>
    </Link>
  );
}
