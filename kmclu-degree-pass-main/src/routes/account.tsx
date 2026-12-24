import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { changePassword, confirmMfaSetup, currentUser, homeFor, logout, startMfaSetup, type StaffUser } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Card, SimplePage } from "@/components/simple-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/account")({
  head: () => ({ meta: [{ title: "My account security — KMCLU" }] }),
  component: AccountPage,
});

const PASSWORD_RULES = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,200}$/;

function AccountPage() {
  const { lang } = useI18n();
  const t = (en: string, hi: string) => (lang === "hi" ? hi : en);
  const navigate = useNavigate();
  const [user, setUser] = useState<StaffUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void currentUser().then((u) => {
      setUser(u);
      setReady(true);
      if (!u) void navigate({ to: "/login" });
    });
  }, [navigate]);

  if (!ready || !user) return null;
  const rs = user.restrictions ?? [];

  return (
    <SimplePage title={t("Account security", "खाता सुरक्षा")}>
      <p className="text-sm text-muted-foreground">
        {user.name} · {user.email} · {user.role}
      </p>
      {rs.length > 0 && (
        <p role="alert" className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {t(
            "Before you can use the portal, finish the steps below. This is required by the university's security policy.",
            "पोर्टल का उपयोग करने से पहले नीचे दिए गए चरण पूरे करें। यह विश्वविद्यालय की सुरक्षा नीति के अनुसार अनिवार्य है।",
          )}
        </p>
      )}

      <div className="mt-6 grid gap-6">
        {(rs.includes("password") || rs.length === 0) && <PasswordCard required={rs.includes("password")} />}
        {!rs.includes("password") && !user.totp_enabled && <MfaCard required={rs.includes("mfa")} />}
        {user.totp_enabled && (
          <Card>
            <h2 className="text-lg font-semibold">{t("Two-step login", "दो-चरणीय लॉगिन")}</h2>
            <p className="mt-2 text-sm text-emerald-800">{t("On. Your account needs a code from your phone at every sign-in.", "चालू। हर साइन इन पर आपके फ़ोन का कोड आवश्यक है।")}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {t("Lost your phone? Use a recovery code, then ask an admin to reset two-step login.", "फ़ोन खो गया? रिकवरी कोड का उपयोग करें, फिर एडमिन से दो-चरणीय लॉगिन रीसेट कराएँ।")}
            </p>
          </Card>
        )}
        {rs.length === 0 && (
          <div className="flex gap-3">
            <Button onClick={() => void navigate({ to: homeFor(user) })}>{t("Continue to the portal", "पोर्टल पर जाएँ")}</Button>
            <Button
              variant="outline"
              onClick={async () => {
                await logout();
                void navigate({ to: "/login", search: { msg: "signed_out" } });
              }}
            >
              {t("Sign out", "साइन आउट")}
            </Button>
          </div>
        )}
      </div>
    </SimplePage>
  );
}

function PasswordCard({ required }: { required: boolean }) {
  const { lang } = useI18n();
  const t = (en: string, hi: string) => (lang === "hi" ? hi : en);
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!PASSWORD_RULES.test(next)) return setError(t("The new password does not meet the rules below.", "नया पासवर्ड नीचे दिए नियमों के अनुसार नहीं है।"));
    if (next !== confirm) return setError(t("The two new passwords do not match.", "दोनों नए पासवर्ड मेल नहीं खाते।"));
    setBusy(true);
    const res = await changePassword(current, next);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    void navigate({ to: "/login", search: { msg: "password_changed" } });
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">
        {required ? t("Set a new password", "नया पासवर्ड सेट करें") : t("Change password", "पासवर्ड बदलें")}
      </h2>
      <form className="mt-4 grid max-w-md gap-3" onSubmit={(e) => void submit(e)}>
        <div className="grid gap-1.5">
          <Label htmlFor="pw-current">{t("Current password", "वर्तमान पासवर्ड")} *</Label>
          <Input id="pw-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pw-new">{t("New password", "नया पासवर्ड")} *</Label>
          <Input id="pw-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required aria-describedby="pw-rules" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pw-confirm">{t("Repeat new password", "नया पासवर्ड दोहराएँ")} *</Label>
          <Input id="pw-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </div>
        <p id="pw-rules" className="text-xs text-muted-foreground">
          {t(
            "At least 10 characters with an upper-case letter, a lower-case letter, a number and a special character. Your last 5 passwords cannot be reused. Passwords expire every 90 days.",
            "कम से कम 10 अक्षर, जिनमें बड़ा अक्षर, छोटा अक्षर, अंक और विशेष चिह्न हो। पिछले 5 पासवर्ड दोबारा उपयोग नहीं किए जा सकते। पासवर्ड हर 90 दिन में समाप्त होता है।",
          )}
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy} className="justify-self-start">
          {t("Save new password", "नया पासवर्ड सहेजें")}
        </Button>
      </form>
    </Card>
  );
}

function MfaCard({ required }: { required: boolean }) {
  const { lang } = useI18n();
  const t = (en: string, hi: string) => (lang === "hi" ? hi : en);
  const navigate = useNavigate();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");

  async function begin() {
    setError("");
    const r = await startMfaSetup();
    if (!r.ok) return setError(r.error);
    setSetup({ secret: r.secret, qr: await QRCode.toDataURL(r.otpauth_uri, { margin: 1, width: 200 }) });
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    const r = await confirmMfaSetup(code.trim());
    if (!r.ok) return setError(r.error);
    setCodes(r.recovery_codes);
  }

  if (codes) {
    return (
      <Card>
        <h2 className="text-lg font-semibold">{t("Save your recovery codes", "अपने रिकवरी कोड सुरक्षित रखें")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t(
            "Each code works once if you lose your phone. They will not be shown again. Print them or keep them somewhere safe — not on this computer.",
            "फ़ोन खोने पर प्रत्येक कोड एक बार काम करता है। ये दोबारा नहीं दिखाए जाएँगे। इन्हें प्रिंट करें या सुरक्षित स्थान पर रखें।",
          )}
        </p>
        <ul className="mt-4 grid max-w-sm grid-cols-2 gap-2 font-mono text-sm">
          {codes.map((c) => (
            <li key={c} className="rounded border border-border bg-muted px-2 py-1">
              {c}
            </li>
          ))}
        </ul>
        <Button className="mt-6" onClick={() => void navigate({ to: "/login", search: { msg: "mfa_on" } })}>
          {t("I have saved them — sign in again", "मैंने सहेज लिए — पुनः साइन इन करें")}
        </Button>
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">{t("Turn on two-step login", "दो-चरणीय लॉगिन चालू करें")}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {required
          ? t("Required for your role. You will need your phone each time you sign in.", "आपकी भूमिका के लिए अनिवार्य। हर साइन इन पर आपके फ़ोन की आवश्यकता होगी।")
          : t("Recommended. You will need your phone each time you sign in.", "अनुशंसित। हर साइन इन पर आपके फ़ोन की आवश्यकता होगी।")}
      </p>
      {!setup ? (
        <Button className="mt-4" onClick={() => void begin()}>
          {t("Start setup", "सेटअप शुरू करें")}
        </Button>
      ) : (
        <form className="mt-4 grid max-w-md gap-3" onSubmit={(e) => void confirm(e)}>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>{t("Install Google Authenticator or Microsoft Authenticator on your phone.", "अपने फ़ोन पर Google Authenticator या Microsoft Authenticator इंस्टॉल करें।")}</li>
            <li>{t("Scan this QR code in the app.", "ऐप में यह QR कोड स्कैन करें।")}</li>
            <li>{t("Type the 6-digit code the app shows.", "ऐप में दिखाया गया 6 अंकों का कोड दर्ज करें।")}</li>
          </ol>
          <img src={setup.qr} alt={t("QR code for your authenticator app", "ऑथेंटिकेटर ऐप के लिए QR कोड")} width={200} height={200} className="rounded border border-border bg-white" />
          <p className="text-xs text-muted-foreground">
            {t("Cannot scan? Enter this key manually:", "स्कैन नहीं हो रहा? यह कुंजी स्वयं दर्ज करें:")} <code className="break-all font-mono">{setup.secret}</code>
          </p>
          <div className="grid gap-1.5">
            <Label htmlFor="mfa-code">{t("6-digit code", "6 अंकों का कोड")} *</Label>
            <Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <Button type="submit" className="justify-self-start">
            {t("Confirm and turn on", "पुष्टि करें और चालू करें")}
          </Button>
        </form>
      )}
      {!setup && error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </Card>
  );
}
