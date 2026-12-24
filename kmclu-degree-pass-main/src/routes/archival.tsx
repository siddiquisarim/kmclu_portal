import { createFileRoute } from "@tanstack/react-router";
import { PolicyView } from "@/components/policy-view";

export const Route = createFileRoute("/archival")({
  head: () => ({ meta: [{ title: "Content Archival Policy — KMCLU" }] }),
  component: () => <PolicyView k="archival" />,
});
