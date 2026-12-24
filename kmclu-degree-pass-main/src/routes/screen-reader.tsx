import { createFileRoute } from "@tanstack/react-router";
import { PolicyView } from "@/components/policy-view";

export const Route = createFileRoute("/screen-reader")({
  head: () => ({ meta: [{ title: "Screen Reader Access — KMCLU" }] }),
  component: () => <PolicyView k="screen-reader" />,
});
