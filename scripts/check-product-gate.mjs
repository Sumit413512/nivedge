import { readFileSync } from "node:fs";
const status = readFileSync("PROJECT_STATUS.md", "utf8");
if (!/product.+(undefined|not defined|blocked|unknown)/is.test(status)) {
  console.error("PROJECT_STATUS.md must explicitly retain the unresolved product-definition gate.");
  process.exit(1);
}
console.log("Product-definition gate is explicitly preserved.");
