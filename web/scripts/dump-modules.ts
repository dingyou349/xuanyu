import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";

const out = resolve(process.cwd(), "../rust/horosa-service/data/modules.json");
writeFileSync(out, JSON.stringify(COMPLETE_MODULE_DIRECTORY, null, 1) + "\n", "utf8");
console.log(`wrote ${out} modules=${COMPLETE_MODULE_DIRECTORY.length}`);
