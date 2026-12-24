import { createFileRoute } from "@tanstack/react-router";
import { PolicyView } from "@/components/policy-view";

export const Route = createFileRoute("/hyperlinking")({
  head: () => ({ meta: [{ title: "Hyperlinking Policy — KMCLU" }] }),
  component: () => <PolicyView k="hyperlinking" />,
});
