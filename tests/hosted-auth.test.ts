import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { readAuthSettings } from "../src/lib/supabase/auth-settings.mjs";

const config = { url: "https://abcdefghijklmnopqrst.supabase.co", key: "sb_publishable_test" };
afterEach(() => mock.restoreAll());

test("hosted email signup and Google sign-in can be enabled independently", async () => {
  const provider = mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    assert.equal(url.href, config.url + "/auth/v1/settings");
    assert.equal(options.redirect, "error");
    assert.deepEqual(options.headers, { apikey: config.key });
    return Response.json({ external: { email: true, google: false }, disable_signup: false });
  });
  assert.deepEqual(await readAuthSettings(config), { emailSignup: true, google: false });
  provider.mock.mockImplementation(async () => Response.json({ external: { email: true, google: true }, disable_signup: true }));
  assert.deepEqual(await readAuthSettings(config), { emailSignup: false, google: true });
});

test("unavailable or malformed provider settings cannot enable Google or expose upstream errors", async () => {
  const provider = mock.method(globalThis, "fetch", async () => new Response("private detail", { status: 403 }));
  await assert.rejects(readAuthSettings(config), /^Error: Could not reach Supabase Auth\.$/);
  provider.mock.mockImplementation(async () => Response.json({ external: { google: "false" } }));
  assert.equal((await readAuthSettings(config)).google, false);
});
