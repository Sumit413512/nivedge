// OpenNext's build generates this module. Keep all routing inside that handler.
import handler from "./.open-next/worker.js";
import { secureWorkerResponse } from "./worker-response-security.mjs";
export * from "./.open-next/worker.js";

export default {
  async fetch(request, env, ctx) {
    return secureWorkerResponse(request, await handler.fetch(request,env,ctx));
  }
};
