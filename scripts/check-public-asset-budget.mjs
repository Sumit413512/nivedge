import {
  lstatSync,
  readFileSync,
  readdirSync
} from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

export const publicAssetBudget = Object.freeze({
  maxTotalJavaScriptGzipBytes: 5_000_000,
  maxLargestJavaScriptGzipBytes: 1_000_000,
  maxTotalCssGzipBytes: 1_000_000,
  maxLargestCssGzipBytes: 400_000,
  maxTotalStaticRawBytes: 25_000_000
});

function emptyMetrics() {
  return {
    fileCount: 0,
    totalStaticRawBytes: 0,
    javascript: {
      fileCount: 0,
      rawBytes: 0,
      gzipBytes: 0,
      largestRawBytes: 0,
      largestGzipBytes: 0,
      largestFile: null
    },
    css: {
      fileCount: 0,
      rawBytes: 0,
      gzipBytes: 0,
      largestRawBytes: 0,
      largestGzipBytes: 0,
      largestFile: null
    }
  };
}

function collectFiles(root) {
  if (!lstatSync(root).isDirectory()) {
    throw new Error("Public asset budget root must be a real directory.");
  }

  const pending = [root];
  const files = [];

  while (pending.length) {
    const directory = pending.pop();
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error("Unexpected symbolic link in public asset budget tree.");
      }
      if (entry.isDirectory()) {
        pending.push(path);
        continue;
      }
      if (!entry.isFile()) {
        throw new Error("Unexpected non-file public asset.");
      }
      files.push(path);
    }
  }

  return files;
}

function updateKind(metrics, key, relativePath, buffer) {
  const kind = metrics[key];
  const rawBytes = buffer.byteLength;
  const gzipBytes = gzipSync(buffer, { level: 9 }).byteLength;

  kind.fileCount += 1;
  kind.rawBytes += rawBytes;
  kind.gzipBytes += gzipBytes;

  if (gzipBytes > kind.largestGzipBytes) {
    kind.largestGzipBytes = gzipBytes;
    kind.largestRawBytes = rawBytes;
    kind.largestFile = relativePath;
  }
}

export function measurePublicAssetTree(root) {
  const absoluteRoot = resolve(root);
  const metrics = emptyMetrics();

  for (const path of collectFiles(absoluteRoot)) {
    const buffer = readFileSync(path);
    const relativePath = path.slice(absoluteRoot.length + 1).replaceAll("\\", "/");

    metrics.fileCount += 1;
    metrics.totalStaticRawBytes += buffer.byteLength;

    if (/\.js$/i.test(path)) {
      updateKind(metrics, "javascript", relativePath, buffer);
    } else if (/\.css$/i.test(path)) {
      updateKind(metrics, "css", relativePath, buffer);
    }
  }

  return metrics;
}

export function assertPublicAssetBudget(
  metrics,
  budget = publicAssetBudget
) {
  const failures = [];

  if (
    metrics.javascript.gzipBytes >
    budget.maxTotalJavaScriptGzipBytes
  ) {
    failures.push(
      `total JavaScript gzip ${metrics.javascript.gzipBytes} > ${budget.maxTotalJavaScriptGzipBytes}`
    );
  }

  if (
    metrics.javascript.largestGzipBytes >
    budget.maxLargestJavaScriptGzipBytes
  ) {
    failures.push(
      `largest JavaScript gzip ${metrics.javascript.largestGzipBytes} > ${budget.maxLargestJavaScriptGzipBytes} (${metrics.javascript.largestFile ?? "unknown"})`
    );
  }

  if (metrics.css.gzipBytes > budget.maxTotalCssGzipBytes) {
    failures.push(
      `total CSS gzip ${metrics.css.gzipBytes} > ${budget.maxTotalCssGzipBytes}`
    );
  }

  if (
    metrics.css.largestGzipBytes >
    budget.maxLargestCssGzipBytes
  ) {
    failures.push(
      `largest CSS gzip ${metrics.css.largestGzipBytes} > ${budget.maxLargestCssGzipBytes} (${metrics.css.largestFile ?? "unknown"})`
    );
  }

  if (
    metrics.totalStaticRawBytes >
    budget.maxTotalStaticRawBytes
  ) {
    failures.push(
      `total static raw ${metrics.totalStaticRawBytes} > ${budget.maxTotalStaticRawBytes}`
    );
  }

  if (failures.length) {
    throw new Error(
      "Public asset budget exceeded: " + failures.join("; ")
    );
  }
}

export function formatPublicAssetBudgetEvidence(
  metrics,
  budget = publicAssetBudget
) {
  return {
    kind: "nivedge-public-asset-budget-v1",
    scope:
      "Next.js .next/static union-of-build-assets regression evidence; not route-specific transferred bytes, browser cache behavior, third-party widget weight or Core Web Vitals.",
    budgets: budget,
    observed: metrics
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const roots = process.argv.slice(2);
  if (roots.length !== 1 || roots[0] !== ".next/static") {
    throw new Error(
      "Public asset budget accepts exactly .next/static."
    );
  }

  const metrics = measurePublicAssetTree(roots[0]);
  assertPublicAssetBudget(metrics);
  console.log(
    JSON.stringify(
      formatPublicAssetBudgetEvidence(metrics),
      null,
      2
    )
  );
}
