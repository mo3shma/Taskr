import { AuthForm } from "@/components/auth-form";
import { enabledProviders } from "@/lib/auth";

export default function LoginPage() {
  return <AuthForm mode="login" providers={enabledProviders} />;
}
