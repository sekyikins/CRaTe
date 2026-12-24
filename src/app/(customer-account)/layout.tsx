import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { CustomerShell } from "@/components/CustomerShell";

export default async function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/account");
  }

  return <CustomerShell user={user}>{children}</CustomerShell>;
}
