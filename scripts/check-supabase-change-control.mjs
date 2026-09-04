import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const draftsDir = "supabase/drafts";
const migrationsDir = "supabase/migrations";

if (!existsSync(draftsDir)) {
  console.error("supabase/drafts must exist while database design is in source-review state.");
  process.exit(1);
}

const drafts = readdirSync(draftsDir).filter((name) => name.endsWith(".sql"));
if (drafts.length === 0) {
  console.error("Expected at least one reviewed Supabase SQL draft.");
  process.exit(1);
}

for (const file of drafts) {
  const content = readFileSync(join(draftsDir, file), "utf8");
  const header = content.slice(0, 700);
  if (!header.includes("DRAFT SQL") || !header.includes("NOT AN EXECUTABLE MIGRATION")) {
    console.error(`${file} is missing the mandatory non-executable draft header.`);
    process.exit(1);
  }
}

if (existsSync(migrationsDir)) {
  const executableSql = readdirSync(migrationsDir).filter((name) => name.endsWith(".sql"));
  if (executableSql.length > 0) {
    console.error("Executable Supabase migrations are not authorized yet. Keep reviewed SQL in supabase/drafts until the migration gate is explicitly advanced.");
    process.exit(1);
  }
}

console.log(`Supabase change control verified: ${drafts.length} SQL draft(s), zero executable migrations.`);
