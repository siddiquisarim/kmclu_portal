import { createFileRoute } from "@tanstack/react-router";
import { PolicyView } from "@/components/policy-view";

export const Route = createFileRoute("/grievance")({
  head: () => ({ meta: [{ title: "Grievance Redressal — KMCLU" }] }),
  component: () => <PolicyView k="grievance" />,
});
