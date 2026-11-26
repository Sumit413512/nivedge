// OpenNext's build generates this module. Keep all routing inside that handler.
import handler from "./.open-next/worker.js";
import { secureWorkerResponse } from "./worker-response-security.mjs";
import { checkEdgeRequestBudget } from "./worker-request-budget.mjs";
export * from "./.open-next/worker.js";

export default {
  async fetch(request, env, ctx) {
    const denied = await checkEdgeRequestBudget(request, env);
    if (denied) return secureWorkerResponse(request, denied);
    return secureWorkerResponse(request, await handler.fetch(request,env,ctx));
  }
};
