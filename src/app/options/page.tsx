import type { Metadata } from "next";

import { OptionsWorkspace } from "./options-workspace";
import { readOptionsWorkspace } from "@/modules/options/option-chain-read-model";

export const metadata: Metadata = {
  title: "Options",
  description:
    "NIVEDGE India-first options workspace for index and stock options with fail-closed market data and paper-first planning."
};

export default async function OptionsPage() {
  const model = await readOptionsWorkspace();

  return (
    <main id="main-content">
      <OptionsWorkspace model={model} />
    </main>
  );
}
