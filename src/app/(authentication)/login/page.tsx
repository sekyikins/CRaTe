"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, ArrowRight, ShieldCheck } from "lucide-react";
import { isStaffRole } from "@/lib/permissions";
import { MOTION_EASE, SPRING_SNAPPY } from "@/lib/motion";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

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
  const [showPassword, setShowPassword] = useState(false);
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
        setError(data.error || "Authentication failed. Check your credentials and try again.");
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
    <div className="grid w-full grid-cols-1 lg:grid-cols-12">
      {/* Editorial Brand Column (Desktop) */}
      <div className="relative hidden lg:flex lg:col-span-6 flex-col justify-between overflow-hidden bg-foreground p-12 text-primary-foreground">
        <img
          src="https://images.unsplash.com/photo-1593062096033-9a26b09da705?auto=format&fit=crop&w=1400&q=80"
          alt="CRaTe curated studio collection"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/40 to-black/25" />

        <div className="relative z-10 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-white/80">
          <ShieldCheck className="size-4" />
          Single Unified Access
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: MOTION_EASE }}
          className="relative z-10 max-w-md"
        >
          <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-white">
            Curated goods &amp; global imports, tracked end to end.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-white/75">
            Sign in to view your ready-stock orders, review GH₵ import
            quotations, or access your assigned operations workspace.
          </p>
        </motion.div>

        <div className="relative z-10 flex items-center justify-between text-[11px] uppercase tracking-widest text-white/60">
          <span>Accra, Ghana</span>
          <span>GHS / GH₵</span>
        </div>
      </div>

      {/* Form Column (Mobile-First) */}
      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8 lg:col-span-6 lg:px-14">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: MOTION_EASE }}
          className="w-full max-w-md"
        >
          <div className="mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {mode === "login"
                ? "Enter your email and password to continue."
                : "Start tracking orders and custom sourcing requests."}
            </p>
          </div>

          {/* Animated Mode Toggle */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 border border-border bg-surface p-1"
          >
            {(["login", "register"] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMode(tab);
                    setError(null);
                  }}
                  className={cn(
                    "relative h-10 text-xs font-semibold uppercase tracking-widest transition-colors cursor-pointer",
                    active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 bg-foreground"
                    />
                  )}
                  <span className="relative z-10">
                    {tab === "login" ? "Sign In" : "Create Account"}
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-5">
            <AnimatePresence initial={false} mode="wait">
              {mode === "register" && (
                <motion.div
                  key="full-name-field"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: MOTION_EASE }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-col gap-1.5 pb-1">
                    <Label htmlFor="auth-name">Full Name</Label>
                    <Input
                      id="auth-name"
                      required
                      autoComplete="name"
                      placeholder="Ama Mensah"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="auth-email">Email Address</Label>
              <Input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="auth-password">Password</Label>
              <div className="relative">
                <Input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder={mode === "login" ? "••••••••" : "At least 8 characters"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-0 top-0 flex size-11 items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error && (
              <Alert variant="destructive">{error}</Alert>
            )}

            <Button type="submit" size="lg" disabled={loading} className="w-full mt-1">
              {loading
                ? "Please wait..."
                : mode === "login"
                ? "Sign In"
                : "Create Account"}
              {!loading && <ArrowRight className="size-4" />}
            </Button>
          </form>

          {/* Compact demo reference */}
          <div className="mt-8 border-t border-border pt-5 text-xs text-muted-foreground">
            <p className="font-semibold uppercase tracking-widest text-[10px] text-foreground">
              Demo Accounts
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 tabular-nums">
              <p>Customer: <span className="text-foreground">alex@example.com</span></p>
              <p>Support: <span className="text-foreground">support@crate.shop</span></p>
              <p>Operations: <span className="text-foreground">staff@crate.shop</span></p>
              <p>Manager: <span className="text-foreground">manager@crate.shop</span></p>
              <p className="sm:col-span-2">
                Super Admin: <span className="text-foreground">admin@crate.shop</span>
              </p>
            </div>
            <p className="mt-2 text-[11px]">
              Passwords: <span className="text-foreground">Customer123!</span> /{" "}
              <span className="text-foreground">Admin123!</span>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center p-12 text-sm text-muted-foreground">
          Loading sign-in...
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
