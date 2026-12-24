import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { submitFeedback } from "@/lib/security-api";
import { useI18n } from "@/lib/i18n";
import { useCaptcha } from "@/components/captcha";
import { Card, SimplePage } from "@/components/simple-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/feedback")({
  head: () => ({ meta: [{ title: "Feedback — KMCLU" }] }),
  component: FeedbackPage,
});

const CATEGORIES = [
  { v: "feedback", en: "General feedback", hi: "सामान्य प्रतिक्रिया" },
  { v: "grievance", en: "Grievance", hi: "शिकायत" },
  { v: "accessibility", en: "Accessibility problem", hi: "सुगम्यता समस्या" },
  { v: "technical", en: "Technical problem", hi: "तकनीकी समस्या" },
  { v: "other", en: "Other", hi: "अन्य" },
];

function FeedbackPage() {
  const { lang } = useI18n();
  const t = (en: string, hi: string) => (lang === "hi" ? hi : en);
  const captcha = useCaptcha();
  const [form, setForm] = useState({ name: "", email: "", phone: "", category: "feedback", message: "" });
  const [error, setError] = useState("");
  const [reference, setReference] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await submitFeedback(form, { headers: captcha.headers() });
    captcha.reset();
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setReference(res.data.reference);
  }

  return (
    <SimplePage title={t("Feedback", "प्रतिक्रिया")}>
      <Card>
        {reference ? (
          <p role="status" className="text-sm">
            {t("Thank you. Your reference number is", "धन्यवाद। आपकी संदर्भ संख्या है")} <strong className="font-mono">{reference}</strong>.
          </p>
        ) : (
          <form className="grid max-w-xl gap-4" onSubmit={(e) => void submit(e)}>
            <div className="grid gap-1.5">
              <Label htmlFor="fb-category">{t("Type", "प्रकार")} *</Label>
              <select id="fb-category" value={form.category} onChange={set("category")} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                {CATEGORIES.map((c) => (
                  <option key={c.v} value={c.v}>
                    {lang === "hi" ? c.hi : c.en}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="fb-name">{t("Name", "नाम")}</Label>
              <Input id="fb-name" value={form.name} onChange={set("name")} maxLength={150} autoComplete="name" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="fb-email">{t("Email", "ईमेल")}</Label>
                <Input id="fb-email" type="email" value={form.email} onChange={set("email")} maxLength={200} autoComplete="email" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="fb-phone">{t("Mobile", "मोबाइल")}</Label>
                <Input id="fb-phone" type="tel" value={form.phone} onChange={set("phone")} maxLength={20} autoComplete="tel" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="fb-message">{t("Message", "संदेश")} *</Label>
              <textarea
                id="fb-message"
                value={form.message}
                onChange={set("message")}
                minLength={10}
                maxLength={2000}
                required
                className="min-h-32 rounded-md border border-input bg-background p-3 text-sm"
              />
            </div>
            {captcha.field}
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className="justify-self-start">
              {t("Send", "भेजें")}
            </Button>
          </form>
        )}
      </Card>
    </SimplePage>
  );
}
