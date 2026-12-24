import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { homeFor, login } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useCaptcha } from "@/components/captcha";
import { Card, SimplePage } from "@/components/simple-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Staff sign in — KMCLU" }] }),
  validateSearch: z.object({ msg: z.enum(["mfa_on", "password_changed", "signed_out"]).optional().catch(undefined) }),
  component: StaffLogin,
});

function StaffLogin() {
  const { lang } = useI18n();
  const t = (en: string, hi: string) => (lang === "hi" ? hi : en);
  const navigate = useNavigate();
  const { msg } = Route.useSearch();
  const captcha = useCaptcha();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [needOtp, setNeedOtp] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await login(email, password, needOtp ? otp.trim() : undefined, { headers: captcha.headers() });
    setBusy(false);
    captcha.reset(); // every attempt needs a fresh image
    if (res.ok) {
      setPassword("");
      void navigate({ to: homeFor(res.user) });
      return;
    }
    if (res.code === "MFA_REQUIRED") {
      setNeedOtp(true);
      return;
    }
    setError(res.error);
  }

  const notice =
    msg === "mfa_on"
      ? t("Two-step login is on. Sign in again with the code from your app.", "दो-चरणीय लॉगिन चालू है। अपने ऐप के कोड से पुनः साइन इन करें।")
      : msg === "password_changed"
        ? t("Password changed. Please sign in with your new password.", "पासवर्ड बदल गया। नए पासवर्ड से साइन इन करें।")
        : msg === "signed_out"
          ? t("You have been signed out.", "आप साइन आउट हो गए हैं।")
          : null;

  return (
    <SimplePage title={t("Staff sign in", "स्टाफ साइन इन")} width="max-w-md">
      <Card>
        {notice && (
          <p role="status" className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
            {notice}
          </p>
        )}
        <form className="grid gap-4" onSubmit={(e) => void submit(e)} aria-describedby={error ? "login-error" : undefined}>
          <div className="grid gap-1.5">
            <Label htmlFor="login-email">{t("Email", "ईमेल")} *</Label>
            <Input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required disabled={needOtp} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="login-password">{t("Password", "पासवर्ड")} *</Label>
            <Input id="login-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required disabled={needOtp} />
          </div>
          {needOtp && (
            <div className="grid gap-1.5">
              <Label htmlFor="login-otp">{t("6-digit code from your authenticator app", "ऑथेंटिकेटर ऐप का 6 अंकों का कोड")} *</Label>
              <Input
                id="login-otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                maxLength={11}
                required
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                {t("Lost your phone? Enter one of your recovery codes instead.", "फ़ोन खो गया? इसके स्थान पर कोई रिकवरी कोड दर्ज करें।")}
              </p>
            </div>
          )}
          {captcha.field}
          {error && (
            <p id="login-error" role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? t("Signing in…", "साइन इन हो रहा है…") : t("Sign in", "साइन इन")}
          </Button>
        </form>
      </Card>
    </SimplePage>
  );
}
