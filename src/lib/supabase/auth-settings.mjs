/**
 * Read public provider availability without creating a session or sending user data.
 * @param {{url: string, key: string}} config
 */
export async function readAuthSettings({ url, key }) {
  const response = await fetch(new URL("/auth/v1/settings", url), {
    headers: { apikey: key },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Could not reach Supabase Auth.");
  const settings = await response.json();
  return {
    emailSignup: settings?.external?.email === true && settings.disable_signup !== true,
    google: settings?.external?.google === true,
  };
}
