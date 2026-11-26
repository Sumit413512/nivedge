import { lstatSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Inspect only public asset trees, not private server/debug artifacts.
export function assertPublicAssetTree(root) {
  if (!lstatSync(root).isDirectory()) throw new Error("Public asset root must be a real directory.");
  const pending = [root];
  while (pending.length) {
    const directory = pending.pop();
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error("Unexpected symbolic link in public asset tree.");
      if (entry.isDirectory()) { pending.push(path); continue; }
      if (!entry.isFile()) throw new Error("Unexpected non-file public asset.");
      if (/\.map(?:\.(?:gz|br))?$/i.test(entry.name)) {
        throw new Error("Public source-map artifact detected; deployment blocked.");
      }
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const roots = process.argv.slice(2);
  if (roots.length !== 1 || ![".next/static", ".open-next/assets"].includes(roots[0])) {
    throw new Error("Select exactly one supported public build asset root.");
  }
  assertPublicAssetTree(roots[0]);
  if (roots[0] === ".next/static") {
    let publicExists = true;
    try { lstatSync("public"); }
    catch (error) { if (error?.code !== "ENOENT") throw error; publicExists = false; }
    if (publicExists) assertPublicAssetTree("public");
  }
  console.log("Public build asset policy passed.");
}
