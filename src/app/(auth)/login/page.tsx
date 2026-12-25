import { AuthForm } from "@/components/auth-form";
import { getSupabaseConfig } from "@/lib/supabase/config";
export const metadata = { title: "Sign in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <AuthForm mode="login" configured={!!getSupabaseConfig()} initialError={error ? "That sign-in link couldn’t be verified. It may have expired or already been used. Please try signing in again." : undefined} />;
}
