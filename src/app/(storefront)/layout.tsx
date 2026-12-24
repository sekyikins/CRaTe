import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { getCurrentUser } from "@/lib/auth";

export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-zinc-900">
      <Navbar initialUser={user} />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
