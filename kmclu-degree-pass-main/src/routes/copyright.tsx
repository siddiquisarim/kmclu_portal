import { createFileRoute } from "@tanstack/react-router";
import { PolicyView } from "@/components/policy-view";

export const Route = createFileRoute("/copyright")({
  head: () => ({ meta: [{ title: "Copyright Policy — KMCLU" }] }),
  component: () => <PolicyView k="copyright" />,
});
