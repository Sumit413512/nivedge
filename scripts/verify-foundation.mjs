import { existsSync, readFileSync } from "node:fs";
const required = [
  "package.json", "tsconfig.json", "next.config.ts", ".env.example",
  "src/app/layout.tsx", "src/app/page.tsx", "src/app/globals.css", "src/app/healthz/route.ts",
  "src/lib/supabase/browser.ts", "src/lib/supabase/server.ts"
];
const missing = required.filter((p) => !existsSync(p));
if (missing.length) { console.error("Missing foundation files:", missing); process.exit(1); }
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
for (const key of ["next", "react", "react-dom", "@supabase/ssr", "@supabase/supabase-js"]) {
  if (!pkg.dependencies?.[key]) { console.error(`Missing dependency ${key}`); process.exit(1); }
}
console.log(`Foundation verification passed (${required.length} required files).`);
