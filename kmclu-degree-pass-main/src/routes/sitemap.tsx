import { createFileRoute, Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { Card, SimplePage } from "@/components/simple-page";

export const Route = createFileRoute("/sitemap")({
  head: () => ({ meta: [{ title: "Sitemap — KMCLU" }] }),
  component: Sitemap,
});

const GROUPS = [
  {
    en: "Student services",
    hi: "छात्र सेवाएँ",
    links: [
      { to: "/", en: "Home", hi: "मुखपृष्ठ" },
      { to: "/request", en: "New request", hi: "नया अनुरोध" },
      { to: "/track", en: "Track existing request", hi: "अनुरोध ट्रैक करें" },
      { to: "/evaluation", en: "Answer-sheet copy & challenge evaluation", hi: "उत्तर पुस्तिका की प्रति एवं चुनौती मूल्यांकन" },
    ],
  },
  {
    en: "Help",
    hi: "सहायता",
    links: [
      { to: "/help", en: "Help & FAQ", hi: "सहायता एवं प्रश्नोत्तर" },
      { to: "/contact", en: "Contact Us", hi: "संपर्क करें" },
      { to: "/feedback", en: "Feedback", hi: "प्रतिक्रिया" },
      { to: "/grievance", en: "Grievance Redressal", hi: "शिकायत निवारण" },
      { to: "/screen-reader", en: "Screen Reader Access", hi: "स्क्रीन रीडर सुविधा" },
    ],
  },
  {
    en: "Policies",
    hi: "नीतियाँ",
    links: [
      { to: "/terms", en: "Terms & Conditions", hi: "नियम एवं शर्तें" },
      { to: "/privacy", en: "Privacy Policy", hi: "गोपनीयता नीति" },
      { to: "/copyright", en: "Copyright Policy", hi: "कॉपीराइट नीति" },
      { to: "/hyperlinking", en: "Hyperlinking Policy", hi: "हाइपरलिंकिंग नीति" },
      { to: "/disclaimer", en: "Disclaimer", hi: "अस्वीकरण" },
      { to: "/accessibility", en: "Accessibility Statement", hi: "सुगम्यता विवरण" },
      { to: "/archival", en: "Content Archival Policy", hi: "सामग्री संग्रह नीति" },
    ],
  },
  {
    en: "University staff",
    hi: "विश्वविद्यालय कर्मचारी",
    links: [
      { to: "/login", en: "Staff sign in", hi: "स्टाफ साइन इन" },
      { to: "/staff", en: "Department dashboard", hi: "विभागीय डैशबोर्ड" },
    ],
  },
] as const;

function Sitemap() {
  const { lang } = useI18n();
  const l = (x: { en: string; hi: string }) => (lang === "hi" ? x.hi : x.en);
  return (
    <SimplePage title={lang === "hi" ? "साइटमैप" : "Sitemap"}>
      <div className="grid gap-6 sm:grid-cols-2">
        {GROUPS.map((g) => (
          <Card key={g.en}>
            <h2 className="text-base font-semibold">{l(g)}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {g.links.map((x) => (
                <li key={x.to}>
                  <Link to={x.to} className="text-primary underline underline-offset-4">
                    {l(x)}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </SimplePage>
  );
}
