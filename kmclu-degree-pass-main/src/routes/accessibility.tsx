import { createFileRoute } from "@tanstack/react-router";
import { PolicyView } from "@/components/policy-view";

export const Route = createFileRoute("/accessibility")({
  head: () => ({ meta: [{ title: "Accessibility Statement — KMCLU" }] }),
  component: () => <PolicyView k="accessibility" />,
});
