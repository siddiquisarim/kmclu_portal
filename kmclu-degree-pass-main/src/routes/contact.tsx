import { createFileRoute } from "@tanstack/react-router";
import { PolicyView } from "@/components/policy-view";

export const Route = createFileRoute("/contact")({
  head: () => ({ meta: [{ title: "Contact Us — KMCLU" }] }),
  component: () => <PolicyView k="contact" />,
});
