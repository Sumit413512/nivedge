import type { Metadata } from "next";

import { TraderWorkspace } from "./trader-workspace";
import { readTraderWorkspaceOpportunities } from "@/modules/trader/workspace-read-model";

export const metadata: Metadata = {
  title: "Trader Workspace",
  description:
    "Evidence-first NIVEDGE workspace for inspecting published trade setups, paper-trade planning and auditable decision context."
};

export default async function TraderPage() {
  const opportunities = await readTraderWorkspaceOpportunities();

  return (
    <main id="main-content">
      <TraderWorkspace opportunities={opportunities} />
    </main>
  );
}
