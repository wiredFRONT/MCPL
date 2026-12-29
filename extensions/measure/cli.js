// MCPL. Summarize an events file from the command line. The one summarizer; the staff view uses the same code.
//   node extensions/measure/cli.js path/to/events.jsonl [dev|prod]
import { readFileSync } from "node:fs";
import { parse, summarize } from "./lib/summarize.js";

const [file, environment = "all"] = process.argv.slice(2);
if (!file) { console.error("usage: node extensions/measure/cli.js <events file> [dev|prod]"); process.exit(2); }
console.log(JSON.stringify(summarize(parse(readFileSync(file, "utf8")), { environment }), null, 2));
