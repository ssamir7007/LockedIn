export class InvalidAiOutput extends Error {
  constructor() { super("The AI returned an invalid plan twice. Your existing data is unchanged. Please try again."); }
}

// Exactly two attempts. Provider/network errors are handled outside this loop;
// only JSON/validation errors qualify for the single repair attempt.
export async function generateValidated<T>(generate: (repair?: string) => Promise<unknown>, validate: (value: unknown) => T) {
  let repair: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await generate(repair);
    try { return validate(raw); }
    catch (error) { repair = error instanceof Error ? error.message.slice(0, 1800) : "Invalid JSON structure."; }
  }
  throw new InvalidAiOutput();
}
