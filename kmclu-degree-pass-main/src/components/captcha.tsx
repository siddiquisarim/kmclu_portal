import { useCallback, useEffect, useState } from "react";
import { apiGet } from "@/lib/api-client";
import { useI18n } from "@/lib/i18n";

type Challenge = { id: string; image: string | null };

/**
 * Self-hosted image CAPTCHA. Usage:
 *   const captcha = useCaptcha();
 *   <form>… {captcha.field} …</form>
 *   await apiSend(…, { headers: captcha.headers() });  then captcha.reset() after each attempt
 */
export function useCaptcha() {
  const { lang } = useI18n();
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState(false);

  const reset = useCallback(() => {
    setAnswer("");
    apiGet<Challenge>("/captcha")
      .then((c) => {
        setChallenge(c);
        setError(false);
      })
      .catch(() => setError(true));
  }, []);

  useEffect(() => {
    reset();
  }, [reset]);

  const disabled = challenge?.id === "disabled";
  const headers = (): Record<string, string> =>
    challenge && !disabled ? { "X-Captcha-Id": challenge.id, "X-Captcha-Answer": answer.trim() } : {};

  const t = (en: string, hi: string) => (lang === "hi" ? hi : en);

  const field = disabled ? null : (
    <div className="grid gap-1.5">
      <label htmlFor="captcha-answer" className="text-sm font-medium">
        {t("Enter the characters shown", "चित्र में दिखाए गए अक्षर दर्ज करें")} *
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {challenge?.image ? (
          <img
            src={challenge.image}
            alt={t(
              "Security check image. If you cannot read it, use the new image button, or contact the help desk.",
              "सुरक्षा जाँच चित्र। यदि आप इसे पढ़ नहीं पा रहे हैं, तो नया चित्र बटन दबाएँ या सहायता डेस्क से संपर्क करें।",
            )}
            width={160}
            height={56}
            className="rounded border border-border bg-white"
          />
        ) : (
          <span className="text-xs text-muted-foreground">{error ? t("Could not load the image.", "चित्र लोड नहीं हो सका।") : "…"}</span>
        )}
        <button type="button" onClick={reset} className="rounded border border-input px-2 py-1 text-xs hover:bg-accent">
          {t("New image", "नया चित्र")}
        </button>
      </div>
      <input
        id="captcha-answer"
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        required
        maxLength={10}
        className="h-10 w-44 rounded-md border border-input bg-background px-3 text-sm"
      />
    </div>
  );

  return { field, headers, reset };
}
