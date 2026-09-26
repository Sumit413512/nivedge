import { readFileSync } from "node:fs";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function assert(condition, message) {
  if (!condition) {
    console.error(message);
    process.exit(1);
  }
}

function parseSemver(value, label) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/.exec(value);
  assert(match, `${label} must use an exact semantic version, received "${value}".`);
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

function sameMajorMinor(a, b) {
  return a.major === b.major && a.minor === b.minor;
}

function compareSemver(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

function satisfiesCaret(versionValue, rangeValue) {
  const match = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(rangeValue);
  assert(match, `Unsupported peer range "${rangeValue}" in dependency coherence guard.`);

  const version = parseSemver(versionValue, "Peer dependency version");
  const floor = { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };

  if (compareSemver(version, floor) < 0) return false;
  if (floor.major > 0) return version.major === floor.major;
  if (floor.minor > 0) return version.major === 0 && version.minor === floor.minor;
  return version.major === 0 && version.minor === 0 && version.patch === floor.patch;
}

const packageJson = readJson("package.json");
const lockfile = readJson("package-lock.json");
const lockRoot = lockfile.packages?.[""];

assert(lockfile.lockfileVersion === 3, "Nivedge expects npm lockfileVersion 3.");
assert(lockRoot, "package-lock.json must contain the root package entry.");

const sections = ["dependencies", "devDependencies"];

for (const section of sections) {
  const manifestEntries = packageJson[section] ?? {};
  const lockEntries = lockRoot[section] ?? {};

  for (const [name, version] of Object.entries(manifestEntries)) {
    parseSemver(version, `${section}.${name}`);
    assert(lockEntries[name] === version, `Lock root drift: ${section}.${name} must equal package.json (${version}).`);

    const packageEntry = lockfile.packages?.[`node_modules/${name}`];
    assert(packageEntry, `Lockfile is missing node_modules/${name}.`);
    assert(packageEntry.version === version, `Lock package drift: ${name} is ${packageEntry.version}, expected ${version}.`);
  }
}

const react = parseSemver(packageJson.dependencies.react, "react");
const reactDom = parseSemver(packageJson.dependencies["react-dom"], "react-dom");
assert(packageJson.dependencies.react === packageJson.dependencies["react-dom"], "react and react-dom must use the same exact version.");

const reactTypes = parseSemver(packageJson.devDependencies["@types/react"], "@types/react");
const reactDomTypes = parseSemver(packageJson.devDependencies["@types/react-dom"], "@types/react-dom");
assert(sameMajorMinor(react, reactTypes), "@types/react must stay on the same major/minor line as react.");
assert(sameMajorMinor(reactDom, reactDomTypes), "@types/react-dom must stay on the same major/minor line as react-dom.");

const ssrPeer = lockfile.packages?.["node_modules/@supabase/ssr"]?.peerDependencies?.["@supabase/supabase-js"];
assert(typeof ssrPeer === "string", "@supabase/ssr must declare its @supabase/supabase-js peer range in the lockfile.");
assert(
  satisfiesCaret(packageJson.dependencies["@supabase/supabase-js"], ssrPeer),
  `@supabase/supabase-js ${packageJson.dependencies["@supabase/supabase-js"]} does not satisfy @supabase/ssr peer ${ssrPeer}.`
);

console.log("Dependency coherence checks passed: exact pins, manifest/lock parity, React pairing and Supabase peer compatibility are intact.");
