import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const smoke = readFileSync(
  "scripts/product-rehearsal/test-accessibility-smoke.mjs",
  "utf8"
);
const workflow = readFileSync(
  ".github/workflows/product-rehearsal.yml",
  "utf8"
);
const globals = readFileSync(
  "src/app/globals.css",
  "utf8"
);

for (const required of [
  "Accessibility.getFullAXTree",
  "Skip to main content",
  "Primary navigation",
  "NIVEDGE home",
  "assertInteractiveNames",
  'reducedMotion: "reduce"',
  "(prefers-reduced-motion: reduce)",
  "scrollBehavior",
  "maxTransitionSeconds",
  "maxAnimationSeconds",
  "viewport: { width: 640, height: 720 }",
  "htmlScrollWidth",
  "htmlClientWidth",
  '"/paper-trades"',
  "not WCAG or assistive-technology certification"
]) {
  assert(
    smoke.includes(required),
    `Accessibility smoke is missing required behavior/boundary: ${required}`
  );
}

assert(
  globals.includes("@media (prefers-reduced-motion: reduce)") &&
    globals.includes("scroll-behavior: auto !important") &&
    globals.includes("animation-duration: .01ms !important") &&
    globals.includes("transition-duration: .01ms !important"),
  "Global reduced-motion CSS must remain present and bounded."
);

assert(
  workflow.includes(
    "node scripts/product-rehearsal/test-accessibility-smoke.mjs"
  ),
  "Isolated product rehearsal must execute the accessibility/reflow smoke against the running local app."
);

assert(
  workflow.indexOf(
    "node scripts/product-rehearsal/test-accessibility-smoke.mjs"
  ) >
    workflow.indexOf(
      "node scripts/product-rehearsal/test-browser.mjs"
    ),
  "Accessibility smoke must run after the main product/browser journey so it cannot replace existing behavioral acceptance."
);

for (const forbidden of [
  "axe-core",
  "WCAG certified",
  "screen reader certified",
  "accessibility certified",
  "production certified"
]) {
  assert(
    !smoke.toLowerCase().includes(forbidden.toLowerCase()),
    `Development smoke must not make unsupported accessibility claims: ${forbidden}`
  );
}

console.log(
  "Accessibility/reflow source contract passed: Chromium AX-tree smoke, skip link, interactive naming, reduced motion, 200%-zoom reflow equivalent and non-certification boundary verified."
);
