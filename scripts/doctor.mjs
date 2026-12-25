import { existsSync } from "node:fs";
import { readAuthSettings } from "../src/lib/supabase/auth-settings.mjs";

// Reports readiness only. Never prints secrets or writes configuration.
let failures = 0;
function check(ok, label, help) {
  console.log(`${ok ? "PASS" : "NEEDS SETUP"}  ${label}${ok ? "" : ` — ${help}`}`);
  if (!ok) failures++;
}
check(Number(process.versions.node.split(".")[0]) >= 22, "Node.js 22 or newer", "Install Node.js 22+.");
if (existsSync(".env.local")) {
  try { process.loadEnvFile(".env.local"); } catch { check(false, ".env.local is readable", "Check the env file format; values were not displayed."); }
} else check(false, ".env.local exists", "Copy .env.example to .env.local once, then configure it.");

function parseOrigin(value) {
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) return null;
    return url;
  } catch { return null; }
}
check(parseOrigin(process.env.APP_URL), "APP_URL is a valid app origin", "Use http://localhost:3000 for development or your HTTPS app origin.");
const project = parseOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
const hosted = project && /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(project.origin);
check(hosted, "Hosted Supabase project URL", "Copy the HTTPS project URL from the project's Connect dialog.");
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
let publicKey = /^sb_publishable_[a-zA-Z0-9_-]+$/.test(key ?? "");
if (key?.split(".").length === 3) {
  try { publicKey = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role === "anon"; } catch { publicKey = false; }
}
check(publicKey, "Supabase publishable/anon key", "Copy the project's publishable key. Never use a secret or service-role key here.");
check(Boolean(process.env.AI_API_KEY?.trim()), "Server-only AI_API_KEY", "Add a Groq free-plan key for AI features. Auth and trackers work without it.");
const exposedSecrets = Object.keys(process.env).some((name) => name.startsWith("NEXT_PUBLIC_") && /(?:AI_API_KEY|GROQ|SECRET|SERVICE_ROLE)/i.test(name) && process.env[name]);
check(!exposedSecrets, "No private keys in public environment names", "Remove any AI/provider/secret keys from NEXT_PUBLIC_ variables.");
if (hosted && publicKey && process.argv.includes("--live")) {
  try {
    const settings = await readAuthSettings({ url: project.origin, key });
    check(settings.emailSignup, "Email signup is enabled", "Enable email signup in Supabase Auth.");
    check(settings.google, "Google sign-in is enabled", "Enable Google in Supabase Auth and add your Google OAuth credentials there.");
  } catch {
    check(false, "Supabase Auth connection", "Check the project status, internet connection, URL and publishable key.");
  }
}
console.log(failures ? `\n${failures} setup item(s) remain. See README.md. No values were printed and no services were changed.` : "\nChecks passed. See README.md to verify login, saved data and AI responses.");
process.exitCode = failures ? 1 : 0;
