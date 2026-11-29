// Evaluation du retrieval de la vue IA : les questions dorees de questions.json, sans LLM.
// Usage : node eval.mjs <catalogue.json>. Sortie : une ligne par question, exit 1 si un echec.
import { readFileSync } from "node:fs";
import { select } from "./ask.js";

const catalog = JSON.parse(readFileSync(process.argv[2], "utf8"));
const questions = JSON.parse(readFileSync(new URL("./questions.json", import.meta.url), "utf8"));

function check(question) {
  const out = select(catalog, question.q);
  const failures = [];
  const e = question.expect || {};
  if (e.sources && !e.sources.some((t) => out.sources.some((s) => s.table === t))) {
    failures.push(`sources attendues parmi ${JSON.stringify(e.sources)}, obtenues: ${out.sources.map((s) => s.table).join(", ") || "aucune"}`);
  }
  if (e.columns && !e.columns.some(([t, c]) => out.sources.some((s) => s.table === t && s.columns.includes(c)))) {
    failures.push(`colonnes attendues parmi ${JSON.stringify(e.columns)}`);
  }
  if (e.path_up && !e.path_up.some(([t, c]) => out.paths.some((p) => p.up.some(([pt, pc]) => pt === t && pc === c)))) {
    failures.push(`chemin amont attendu parmi ${JSON.stringify(e.path_up)}`);
  }
  if (e.related_down && !e.related_down.some(([t, d]) => (out.related.find((r) => r.table === t) || { down: [] }).down.includes(d))) {
    failures.push(`descendance attendue parmi ${JSON.stringify(e.related_down)}`);
  }
  return failures;
}

let failed = 0;
for (const question of questions) {
  const failures = check(question);
  if (failures.length) {
    failed += 1;
    console.log(`ECHEC  ${question.q}`);
    failures.forEach((f) => console.log(`       - ${f}`));
  } else {
    console.log(`ok     ${question.q}`);
  }
}
console.log(failed ? `${failed} question(s) en echec sur ${questions.length}` : `${questions.length}/${questions.length} questions passes`);
process.exit(failed ? 1 : 0);
