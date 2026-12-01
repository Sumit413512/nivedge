// OpenNext's build generates this module. Keep all routing inside that handler.
import handler from "./.open-next/worker.js";
import { correlateWorkerRequest } from "./worker-correlation.mjs";
import { secureWorkerResponse } from "./worker-response-security.mjs";
import { checkEdgeRequestBudget } from "./worker-request-budget.mjs";
import { checkWorkerMaintenance } from "./worker-maintenance.mjs";
import { routeMarketStream } from "./market-stream-route.mjs";
import { MarketStreamRoom as MarketStreamRoomBase } from "./market-stream-room.mjs";
export * from "./.open-next/worker.js";

// Keep the implementation in its focused module, but expose a concrete named
// class from the Worker entrypoint so Cloudflare can bind it as a Durable Object.
export class MarketStreamRoom extends MarketStreamRoomBase {}

export default {
  async fetch(request, env, ctx) {
    const correlated = correlateWorkerRequest(request);
    const maintenance = checkWorkerMaintenance(correlated.request, env);
    if (maintenance) {
      return secureWorkerResponse(
        correlated.request,
        maintenance,
        correlated.correlationId
      );
    }

    const denied = await checkEdgeRequestBudget(correlated.request, env);
    if (denied) {
      return secureWorkerResponse(
        correlated.request,
        denied,
        correlated.correlationId
      );
    }

    const marketStream = await routeMarketStream(correlated.request, env);
    if (marketStream) {
      return secureWorkerResponse(
        correlated.request,
        marketStream,
        correlated.correlationId
      );
    }

    return secureWorkerResponse(
      correlated.request,
      await handler.fetch(correlated.request, env, ctx),
      correlated.correlationId
    );
  }
};
