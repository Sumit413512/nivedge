// OpenNext's build generates this module. Keep all routing inside that handler.
import handler from "./.open-next/worker.js";
import { secureWorkerResponse } from "./worker-response-security.mjs";
import { privateMutationAbuseResponse } from "./worker-abuse-policy.mjs";
export * from "./.open-next/worker.js";

export default {
  async fetch(request, env, ctx) {
    const limited = await privateMutationAbuseResponse(request, env);
    if (limited) return secureWorkerResponse(request, limited);
    return secureWorkerResponse(request, await handler.fetch(request,env,ctx));
  }
};
