import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const maxRuntimeLogBytes = 5 * 1024 * 1024;

const fatalMarkers = Object.freeze([
  {
    code: "next_fatal_marker",
    pattern: /^\s*⨯/m
  },
  {
    code: "uncaught_exception",
    pattern: /\buncaughtException\b/i
  },
  {
    code: "unhandled_rejection",
    pattern: /\b(?:UnhandledPromiseRejection|ERR_UNHANDLED_REJECTION)\b/i
  },
  {
    code: "fatal_runtime",
    pattern: /\bFATAL\b/i
  },
  {
    code: "internal_server_error",
    pattern: /\bInternal Server Error\b/i
  },
  {
    code: "address_in_use",
    pattern: /\bEADDRINUSE\b/
  }
]);

export function inspectServerRuntimeLog(
  logContent,
  sensitiveValues = []
) {
  if (typeof logContent !== "string") {
    throw new TypeError("Runtime log content must be text.");
  }

  const fatalCodes = fatalMarkers
    .filter(({ pattern }) => pattern.test(logContent))
    .map(({ code }) => code);

  const exposedSensitiveNames = [];
  for (const item of sensitiveValues) {
    if (
      !item ||
      typeof item.name !== "string" ||
      typeof item.value !== "string" ||
      item.value.length < 8
    ) {
      continue;
    }
    if (logContent.includes(item.value)) {
      exposedSensitiveNames.push(item.name);
    }
  }

  return {
    fatalCodes,
    exposedSensitiveNames
  };
}

function configuredSensitiveValues() {
  return [
    {
      name: "NIVEDGE_PRODUCT_REHEARSAL_DB_URL",
      value: process.env.NIVEDGE_PRODUCT_REHEARSAL_DB_URL ?? ""
    },
    {
      name: "NIVEDGE_PRODUCT_REHEARSAL_ADMIN_KEY",
      value: process.env.NIVEDGE_PRODUCT_REHEARSAL_ADMIN_KEY ?? ""
    }
  ];
}

async function main() {
  const logPathInput = process.argv[2];
  if (!logPathInput) {
    throw new TypeError(
      "Server runtime log path is required."
    );
  }

  const logPath = resolve(logPathInput);
  const metadata = await stat(logPath);
  if (!metadata.isFile()) {
    throw new TypeError(
      "Server runtime log path must reference a file."
    );
  }
  if (metadata.size > maxRuntimeLogBytes) {
    throw new RangeError(
      "Server runtime log exceeds the 5 MiB inspection limit."
    );
  }

  const logContent = await readFile(logPath, "utf8");
  const result = inspectServerRuntimeLog(
    logContent,
    configuredSensitiveValues()
  );

  if (result.fatalCodes.length > 0) {
    throw new Error(
      `Server runtime log contains fatal/unhandled categories: ${result.fatalCodes.join(", ")}. Log content is intentionally not printed.`
    );
  }

  if (result.exposedSensitiveNames.length > 0) {
    throw new Error(
      `Server runtime log contains configured sensitive values for: ${result.exposedSensitiveNames.join(", ")}. Values and log content are intentionally not printed.`
    );
  }

  console.log(
    "Server runtime log safety smoke passed: no fatal/unhandled markers or configured rehearsal DB/admin secret values detected; log content remains unprinted."
  );
}

const invokedUrl =
  process.argv[1] === undefined
    ? ""
    : pathToFileURL(resolve(process.argv[1])).href;

if (invokedUrl === import.meta.url) {
  await main();
}
