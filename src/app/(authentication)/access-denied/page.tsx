import Link from "next/link";
import { ShieldAlert, ArrowLeft, User } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDefaultWorkspacePath, getRoleLabel, isStaffRole } from "@/lib/permissions";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AccessDeniedPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const [{ from }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const workspacePath = user ? getDefaultWorkspacePath(user.role) : "/login";

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md border border-border bg-surface p-8 text-center">
        <div className="mx-auto flex size-12 items-center justify-center border border-destructive/30 bg-red-50 text-destructive">
          <ShieldAlert className="size-5" strokeWidth={1.75} />
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-foreground">
          Access restricted
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          You do not have permission to open{" "}
          <span className="text-foreground font-medium">{from || "this area"}</span>.
        </p>
        {user && (
          <p className="mt-2 text-xs text-muted-foreground">
            Signed in as <strong className="text-foreground">{user.email}</strong>{" "}
            ({getRoleLabel(user.role)})
          </p>
        )}

        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          {user ? (
            <Link href={workspacePath} className={cn(buttonVariants())}>
              <User className="size-3.5" />
              {isStaffRole(user.role) ? "My Workspace" : "My Account"}
            </Link>
          ) : (
            <Link href="/login" className={cn(buttonVariants())}>
              Sign In
            </Link>
          )}
          <Link href="/" className={cn(buttonVariants({ variant: "outline" }))}>
            <ArrowLeft className="size-3.5" />
            Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
