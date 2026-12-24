import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { verifyCertificate, type VerifyResult } from "@/lib/security-api";
import { useI18n } from "@/lib/i18n";
import { Card, SimplePage } from "@/components/simple-page";

export const Route = createFileRoute("/verify/$code")({
  head: () => ({ meta: [{ title: "Verify certificate — KMCLU" }, { name: "robots", content: "noindex" }] }),
  component: VerifyPage,
});

function VerifyPage() {
  const { code } = Route.useParams();
  const { lang } = useI18n();
  const t = (en: string, hi: string) => (lang === "hi" ? hi : en);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void verifyCertificate(code).then((r) => (r.ok ? setResult(r.data) : setError(r.error)));
  }, [code]);

  return (
    <SimplePage title={t("Certificate verification", "प्रमाणपत्र सत्यापन")}>
      <Card>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {!result && !error && <p className="text-sm text-muted-foreground">{t("Checking…", "जाँच हो रही है…")}</p>}
        {result && !result.valid && (
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
            <p className="font-semibold">{t("Not verified", "सत्यापित नहीं")}</p>
            <p className="mt-1">
              {t(
                "No valid certificate matches this code. The document may be altered or not issued by KMCLU. Contact the examination office.",
                "इस कोड से कोई मान्य प्रमाणपत्र नहीं मिला। दस्तावेज़ परिवर्तित हो सकता है या KMCLU द्वारा जारी नहीं है। परीक्षा कार्यालय से संपर्क करें।",
              )}
            </p>
          </div>
        )}
        {result?.valid && (
          <div role="status">
            <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
              {t("Genuine — issued by KMCLU", "प्रामाणिक — KMCLU द्वारा जारी")}
            </p>
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{t("Serial no.", "क्रमांक")}</dt>
              <dd className="font-mono">{result.serial}</dd>
              <dt className="text-muted-foreground">{t("Document", "दस्तावेज़")}</dt>
              <dd>{result.document}</dd>
              <dt className="text-muted-foreground">{t("Name", "नाम")}</dt>
              <dd>{result.full_name}</dd>
              <dt className="text-muted-foreground">{t("Enrollment no.", "नामांकन संख्या")}</dt>
              <dd>{result.enrollment_no}</dd>
              <dt className="text-muted-foreground">{t("Course", "पाठ्यक्रम")}</dt>
              <dd>{result.course}</dd>
              <dt className="text-muted-foreground">{t("Issued on", "जारी तिथि")}</dt>
              <dd>{result.issued_on ?? "—"}</dd>
              {result.fingerprint && (
                <>
                  <dt className="text-muted-foreground">{t("File fingerprint", "फ़ाइल फ़िंगरप्रिंट")}</dt>
                  <dd className="font-mono text-xs">{result.fingerprint}</dd>
                </>
              )}
            </dl>
            <p className="mt-4 text-xs text-muted-foreground">
              {t("Check that these details match the printed certificate exactly.", "जाँचें कि ये विवरण छपे प्रमाणपत्र से पूरी तरह मेल खाते हैं।")}
            </p>
          </div>
        )}
      </Card>
    </SimplePage>
  );
}
