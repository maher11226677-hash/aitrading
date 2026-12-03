import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invokeLLM, listLLMModels } from "./_core/llm";
const validResult = { id: "unit", model: "gpt-6-luna", created: 0, choices: [{ index: 0, message: { role: "assistant", content: "استجابة اختبار وحدة فقط" }, finish_reason: "stop" }] };
beforeEach(() => { vi.stubEnv("MANUS_API_URL", "https://service.unit-only.example"); vi.stubEnv("MANUS_API_KEY", "unit-only-secret"); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });
describe("LLM request safety", () => {
  it("forwards GPT completion cap, reasoning and no tools without max_tokens", async () => {
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify(validResult)));
    vi.stubGlobal("fetch", request);
    await invokeLLM({ model: "gpt-6-luna", messages: [{ role: "user", content: "unit-only" }], reasoning: { effort: "none" }, max_completion_tokens: 700, tool_choice: "none" });
    const body = JSON.parse(request.mock.calls[0][1].body);
    expect(body).toMatchObject({ model: "gpt-6-luna", max_completion_tokens: 700, reasoning: { effort: "none" }, tool_choice: "none" });
    expect(body).not.toHaveProperty("max_tokens"); expect(body).not.toHaveProperty("tools");
  });
  it("converts legacy GPT caps but leaves Gemini max_tokens correct", async () => {
    const request = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify(validResult))));
    vi.stubGlobal("fetch", request);
    await invokeLLM({ model: "gpt-6-luna", messages: [], maxTokens: 700 });
    await invokeLLM({ model: "gemini-3.8-flash", messages: [], max_tokens: 700 });
    expect(JSON.parse(request.mock.calls[0][1].body)).toHaveProperty("max_completion_tokens", 700);
    expect(JSON.parse(request.mock.calls[1][1].body)).toHaveProperty("max_tokens", 700);
  });
  it.each([400, 401, 403, 404])("never retries permanent HTTP %i or exposes error body", async status => {
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "unit-only-secret authorization detail" } }), { status }));
    vi.stubGlobal("fetch", request);
    await expect(invokeLLM({ model: "gpt-6-luna", messages: [] })).rejects.toThrow("AI service could not provide a valid response");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("detects fatal HTTP 200 error body without retry or leaking it", async () => {
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "Insufficient credits: unit-only-secret", fatal: true } })));
    vi.stubGlobal("fetch", request);
    await expect(invokeLLM({ messages: [] })).rejects.toThrow("AI service could not provide a valid response");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("retries only transient 429 once and honors Retry-After", async () => {
    vi.useFakeTimers();
    const request = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "temporarily overloaded" } }), { status: 429, headers: { "Retry-After": "2" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify(validResult)));
    vi.stubGlobal("fetch", request);
    const pending = invokeLLM({ messages: [] });
    await vi.advanceTimersByTimeAsync(1900); expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200); await pending; expect(request).toHaveBeenCalledTimes(2);
  });
  it("retries transient HTTP 200 service error once", async () => {
    vi.useFakeTimers();
    const request = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "Rate limit exceeded", retry_able: true } })))
      .mockResolvedValueOnce(new Response(JSON.stringify(validResult)));
    vi.stubGlobal("fetch", request);
    const pending = invokeLLM({ messages: [] }); await vi.runAllTimersAsync(); await pending;
    expect(request).toHaveBeenCalledTimes(2);
  });
  it.each([{}, { ...validResult, choices: [] }, { ...validResult, choices: [{ message: { content: "" } }] }])("rejects missing/empty result", async result => {
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify(result)));
    vi.stubGlobal("fetch", request); await expect(invokeLLM({ messages: [] })).rejects.toThrow(); expect(request).toHaveBeenCalledTimes(1);
  });
  it("stops aborted requests at timeout without repeated calls", async () => {
    vi.useFakeTimers();
    const request = vi.fn().mockImplementation((_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))));
    vi.stubGlobal("fetch", request);
    const pending = invokeLLM({ messages: [], timeoutMs: 10 });
    const rejection = expect(pending).rejects.toThrow("AI service could not provide a valid response");
    await vi.advanceTimersByTimeAsync(11); await rejection; expect(request).toHaveBeenCalledTimes(1);
  });
  it("validates project model list", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ id: "gpt-6-luna" }] }))));
    expect((await listLLMModels()).data[0].id).toBe("gpt-6-luna");
  });
});
