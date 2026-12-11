import Link from "next/link";
import { resetLinkValid } from "../actions";
import { ResetForm } from "@/components/reset-form";

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ok = await resetLinkValid(token);
  return (
    <div className="brut-card w-full max-w-md p-4">
      <h1 className="text-2xl font-bold">Set a new password</h1>
      {ok ? <ResetForm token={token} /> : (
        <p className="mt-3 text-sm">This link has expired or was already used. Ask your admin for a new one, or <Link className="underline" href="/login">go to sign in</Link>.</p>
      )}
    </div>
  );
}
