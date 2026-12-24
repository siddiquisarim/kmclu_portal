import { createFileRoute } from "@tanstack/react-router";
import { PolicyView } from "@/components/policy-view";

export const Route = createFileRoute("/help")({
  head: () => ({ meta: [{ title: "Help & FAQ — KMCLU" }] }),
  component: () => <PolicyView k="help" />,
});
