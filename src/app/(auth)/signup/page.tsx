import { AuthForm } from "@/components/auth-form";
import { getSupabaseConfig } from "@/lib/supabase/config";
export const metadata = { title: "Create an account" };
export const dynamic = "force-dynamic";
export default function Signup() {
  return <AuthForm mode="signup" configured={!!getSupabaseConfig()} />;
}
