import { AuthForm } from "@/components/auth-form";
import { enabledProviders } from "@/lib/auth";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return <AuthForm mode="register" email={email} providers={enabledProviders} />;
}
