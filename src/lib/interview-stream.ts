import { interviewSnapshotSchema, streamEventSchema, type InterviewSnapshot } from "./interview";

// Each line is a complete event. TextDecoder preserves UTF-8 across network chunks.
export async function readInterviewResponse(response: Response, onDelta: (text: string) => void): Promise<InterviewSnapshot> {
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? "Couldn’t complete the interview request.");
  }
  if (response.headers.get("content-type")?.includes("application/json")) {
    const body = await response.json();
    return interviewSnapshotSchema.parse(body.snapshot);
  }
  if (!response.headers.get("content-type")?.includes("application/x-ndjson") || !response.body) throw new Error("The interview stream is unavailable.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let size = 0;
  let outputSize = 0;
  let snapshot: InterviewSnapshot | undefined;
  function line(value: string) {
    if (!value.trim()) return;
    if (snapshot) throw new Error("Unexpected data after the saved interview.");
    const event = streamEventSchema.parse(JSON.parse(value));
    if (event.type === "error") throw new Error(event.error);
    if (event.type === "done") snapshot = event.snapshot;
    if (event.type === "delta") {
      outputSize += event.text.length;
      if (outputSize > 6000) throw new Error("The response exceeded the interview limit.");
      onDelta(event.text);
    }
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 500000) throw new Error("The interview response was too large.");
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) { line(buffer.slice(0, newline)); buffer = buffer.slice(newline + 1); }
    }
    buffer += decoder.decode();
    if (buffer.trim()) line(buffer);
    if (!snapshot) throw new Error("The stream ended before the save was confirmed. Reload the saved session before retrying.");
    return snapshot;
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
