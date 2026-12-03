import { writeFile } from "node:fs/promises";
import { buildKnowledgePrompt, COMPANY_MODEL, deterministicAnswer, validateKnowledgeAnswer } from "./company";
import { getCompanyDirectory, getCompanySettings } from "./company-db";
import { closeDb } from "./db";
import { invokeLLM, listLLMModels } from "./_core/llm";

// Finite manual service pilot. Does NOT impersonate a user, claim ownership,
// write messages, audit fictitious actions, or change persistent STOP state.
try {
  const catalog = await listLLMModels();
  if (!catalog.data.some(model => model.id === COMPANY_MODEL)) throw new Error("Requested model not in project catalog");
  const directory = await getCompanyDirectory();
  const settings = await getCompanySettings();
  const question = "اشرح هيكل الشركة وعدد الأقسام والشخصيات وحدود المرحلة الأولى";
  if (deterministicAnswer(question) !== null) throw new Error("Pilot question must be knowledge-only");
  const response = await invokeLLM({ model: COMPANY_MODEL, messages: [
    { role: "system", content: buildKnowledgePrompt(directory, settings.stopped, "ceo") },
    { role: "user", content: question },
  ], reasoning: { effort: "none" }, max_completion_tokens: 700, timeoutMs: 20_000, tool_choice: "none" });
  if (response.choices[0]?.finish_reason === "length" || response.choices[0]?.message.tool_calls?.length) throw new Error("Pilot response was truncated or requested tools");
  const answer = validateKnowledgeAnswer(response.choices[0]?.message.content);
  const evidence = { timestamp: new Date().toISOString(), model: response.model, requestedModel: COMPANY_MODEL, reasoningEffort: "none", maxCompletionTokens: 700, finishReason: response.choices[0]?.finish_reason, usage: response.usage, question, answer, sourceLinksPresent: answer.includes("](/knowledge)") && answer.includes("](/team)"), counts: { employees: directory.employees.length, departments: directory.departments.length }, persistentUserDataWritten: false };
  await writeFile("/home/ubuntu/aitrading-backend-pilot.json", JSON.stringify(evidence, null, 2) + "\n", { mode: 0o600 });
  console.log(JSON.stringify(evidence, null, 2));
} catch {
  console.error("Real model pilot failed; no synthetic messages or owner activation were persisted.");
  process.exitCode = 1;
} finally {
  await closeDb();
}
