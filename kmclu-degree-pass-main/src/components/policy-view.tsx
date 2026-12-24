import { POLICIES, type PolicyKey } from "@/lib/policies";
import { useI18n } from "@/lib/i18n";
import { Card, SimplePage } from "@/components/simple-page";

export function PolicyView({ k }: { k: PolicyKey }) {
  const { lang } = useI18n();
  const page = POLICIES[k][lang === "hi" ? "hi" : "en"];
  return (
    <SimplePage title={page.title}>
      <Card>
        <div className="space-y-6 text-sm leading-relaxed">
          {page.sections.map((s, i) => (
            <section key={i}>
              {s.h && <h2 className="mb-2 text-base font-semibold">{s.h}</h2>}
              {s.p?.map((para, j) => (
                <p key={j} className="mb-2">
                  {para}
                </p>
              ))}
              {s.list && (
                <ul className="list-disc space-y-1 pl-5">
                  {s.list.map((li, j) => (
                    <li key={j}>{li}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </Card>
    </SimplePage>
  );
}
