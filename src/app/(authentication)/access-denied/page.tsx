import Link from "next/link";
import { ShieldAlert, ArrowLeft, User } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDefaultWorkspacePath, getRoleLabel, isStaffRole } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function AccessDeniedPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const [{ from }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const workspacePath = user ? getDefaultWorkspacePath(user.role) : "/login";

  return (
    <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 border border-rose-200">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-xl font-bold text-zinc-900">Access Denied</h1>
      <p className="mt-2 text-sm text-zinc-600">
        You do not have permission to access{" "}
        <span className="font-mono text-xs text-zinc-800">{from || "this area"}</span>.
      </p>
      {user && (
        <p className="mt-2 text-xs text-zinc-500">
          Signed in as <strong>{user.email}</strong> ({getRoleLabel(user.role)})
        </p>
      )}

      <div className="mt-6 flex flex-col sm:flex-row gap-2.5 justify-center">
        {user ? (
          <Link
            href={workspacePath}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            <User className="h-4 w-4" />
            {isStaffRole(user.role) ? "Go to My Workspace" : "Go to My Account"}
          </Link>
        ) : (
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            Sign In
          </Link>
        )}
        <Link
          href="/"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-zinc-800 hover:bg-stone-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Storefront
        </Link>
      </div>
    </div>
  );
}
