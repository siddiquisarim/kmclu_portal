import { createFileRoute } from "@tanstack/react-router";
import { PolicyView } from "@/components/policy-view";

export const Route = createFileRoute("/disclaimer")({
  head: () => ({ meta: [{ title: "Disclaimer — KMCLU" }] }),
  component: () => <PolicyView k="disclaimer" />,
});
