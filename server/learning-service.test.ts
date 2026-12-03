import { describe, expect, it } from "vitest";
import { canonicalYouTubeUrl, parseJson3Transcript, parseYouTubeVideoId, validateLearningAnalysis, validateTranscript } from "./learning-service";

describe("YouTube learning input boundaries", () => {
  it.each([
    ["https://www.youtube.com/watch?v=mf5OoIynr8A", "mf5OoIynr8A"],
    ["https://youtu.be/mf5OoIynr8A?t=4", "mf5OoIynr8A"],
    ["https://m.youtube.com/shorts/mf5OoIynr8A", "mf5OoIynr8A"],
  ])("accepts a public supported link: %s", (url, id) => expect(parseYouTubeVideoId(url)).toBe(id));

  it.each([
    "https://example.com/watch?v=mf5OoIynr8A",
    "file:///etc/passwd",
    "https://youtube.com.evil.example/watch?v=mf5OoIynr8A",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/playlist?list=PL1234567890",
  ])("rejects invalid or non-video link: %s", url => expect(() => parseYouTubeVideoId(url)).toThrow());

  it("creates canonical URLs only from validated video ids", () => {
    expect(canonicalYouTubeUrl("mf5OoIynr8A")).toBe("https://www.youtube.com/watch?v=mf5OoIynr8A");
    expect(() => canonicalYouTubeUrl("not-valid")).toThrow();
  });

  it("extracts text segments from YouTube json3 captions", () => {
    const source = JSON.stringify({ events: [{ segs: [{ utf8: "Lesson one" }, { utf8: " matters" }] }, { segs: [{ utf8: "Practice now." }] }] });
    expect(parseJson3Transcript(source)).toBe("Lesson one matters Practice now.");
    expect(parseJson3Transcript("{}" )).toBe("");
  });

  it("bounds transcript length and requires usable text", () => {
    expect(validateTranscript("This is a sufficiently long educational transcript.".repeat(3))).toContain("educational");
    expect(() => validateTranscript("too short")).toThrow();
    expect(() => validateTranscript("x".repeat(50_001))).toThrow();
  });

  it("rejects malformed model output and accepts validated lesson fields", () => {
    const good = { summary: "A concise summary", lessons: [{ title: "One step at a time", goal: "A measurable goal", practice: "Complete one exercise", evidence: "Upload the result" }] };
    expect(validateLearningAnalysis(good).lessons).toHaveLength(1);
    expect(() => validateLearningAnalysis({ summary: "", lessons: [] })).toThrow();
    expect(() => validateLearningAnalysis({ ...good, lessons: [{ title: "x" }] })).toThrow();
  });
});
