// Schreibt docs/hilfe.md aus src/lib/help-content.ts. Nach Änderungen an den Hilfetexten: npm run hilfe
import fs from "node:fs";
import path from "node:path";
import { HELP_AREAS, HELP_TOPICS } from "../src/lib/help-content.ts";
import { helpMarkdown } from "../src/lib/help-markdown.ts";

fs.writeFileSync(path.join(import.meta.dirname, "..", "docs", "hilfe.md"), helpMarkdown(HELP_AREAS, HELP_TOPICS));
