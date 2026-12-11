import { getAllowedDomains } from "@/lib/domains";
import { requireUser } from "@/lib/session";
import { ProfileForms } from "@/components/profile-forms";

export default async function ProfilePage() {
  const me = await requireUser();
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">My profile</h1>
      <ProfileForms name={me.name} email={me.email} domains={await getAllowedDomains()} />
    </div>
  );
}
