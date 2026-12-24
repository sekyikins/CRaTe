"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { isStaffRole } from "@/lib/permissions";

function isSafeRelativePath(path: string | null): path is string {
  return Boolean(path && path.startsWith("/") && !path.startsWith("//"));
}

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "login"
            ? { email, password }
            : { email, password, fullName }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }

      window.dispatchEvent(new Event("crate-cart-updated"));

      const userRole = data.user?.role;
      const defaultPath = data.user?.defaultWorkspacePath || "/account";

      if (isStaffRole(userRole)) {
        if (isSafeRelativePath(nextParam) && nextParam.startsWith("/admin")) {
          router.push(nextParam);
        } else {
          router.push(defaultPath);
        }
      } else {
        if (isSafeRelativePath(nextParam) && !nextParam.startsWith("/admin")) {
          router.push(nextParam);
        } else {
          router.push("/account");
        }
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="flex gap-2 rounded-xl bg-stone-100 p-1 text-sm font-medium">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 rounded-lg py-2 transition ${
              mode === "login"
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-500"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`flex-1 rounded-lg py-2 transition ${
              mode === "register"
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-500"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === "register" && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                Full Name
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-700">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">
              Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-zinc-900 py-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {loading
              ? "Please wait..."
              : mode === "login"
              ? "Sign In"
              : "Create Account"}
          </button>
        </form>

        <div className="mt-6 rounded-xl bg-stone-50 p-3.5 text-xs text-zinc-600 border border-stone-200 space-y-1">
          <p className="font-semibold text-zinc-900">Seeded Role Demo Accounts:</p>
          <p>Super Admin: <code className="font-mono">admin@crate.shop</code> / <code className="font-mono">Admin123!</code></p>
          <p>Manager: <code className="font-mono">manager@crate.shop</code> / <code className="font-mono">Admin123!</code></p>
          <p>Operations: <code className="font-mono">staff@crate.shop</code> / <code className="font-mono">Admin123!</code></p>
          <p>Support: <code className="font-mono">support@crate.shop</code> / <code className="font-mono">Admin123!</code></p>
          <p>Customer: <code className="font-mono">alex@example.com</code> / <code className="font-mono">Customer123!</code></p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-zinc-500">Loading sign-in form...</div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
