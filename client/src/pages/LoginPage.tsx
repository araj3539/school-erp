import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import api from "../lib/api";
import { useAuthStore } from "../store/authStore";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { useUIStore } from "../store/uiStore";

const loginSchema = z.object({
  schoolCode: z
    .string()
    .trim()
    .max(30, "Invalid school code")
    .regex(/^$|^[A-Za-z0-9-]+$/, "Use only letters, numbers and hyphens")
    .optional(),
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});
type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuthStore();
  const { addToast } = useUIStore();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/dashboard";
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (data: LoginForm) => {
    setIsLoading(true);
    try {
      const schoolCode = data.schoolCode?.trim().toUpperCase();
      const response = await api.post("/auth/login", {
        email: data.email.trim().toLowerCase(),
        password: data.password,
        ...(schoolCode ? { schoolCode } : {}),
      });
      login(response.data.user, {
        activeSchoolId: response.data.activeSchoolId,
        schools: response.data.schools,
      });
      addToast("Login successful", "success");
      navigate(from, { replace: true });
    } catch (error: any) {
      const message =
        error.code === "ECONNABORTED"
          ? "The server is taking too long to respond. Please try again."
          : error.response?.data?.error || "Login failed";
      addToast(message, "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-primary-400/35 bg-primary-500/10 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-primary-700">
          <LockKeyhole className="h-3 w-3" aria-hidden="true" />
          <span>Secure Sign In</span>
        </div>
        <h2 className="font-display mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
          Welcome back
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Enter your school credentials to launch your role-scoped command workspace.
        </p>
      </div>

      <div className="surface relative overflow-hidden p-6 shadow-lift sm:p-7">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-primary-500 via-cyan-400 to-indigo-500"
        />

        <div className="space-y-5">
          <Input
            label="School Code"
            type="text"
            {...register("schoolCode")}
            error={errors.schoolCode?.message}
            hint="Required for school accounts. Platform Super Admin can leave this empty."
            placeholder="SCH-1234ABCD"
            autoComplete="organization"
            autoCapitalize="characters"
          />
          <Input
            label="Email"
            type="email"
            {...register("email")}
            error={errors.email?.message}
            placeholder="admin@school.com"
            autoComplete="email"
          />
          <Input
            label="Password"
            type={showPassword ? "text" : "password"}
            {...register("password")}
            error={errors.password?.message}
            placeholder="Enter your password"
            autoComplete="current-password"
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            }
          />
          <Button type="submit" size="lg" className="w-full" loading={isLoading}>
            {isLoading ? "Signing in..." : (
              <>
                <span>Sign in</span>
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </div>
      </div>

      <p className="flex items-center justify-center gap-1.5 text-center text-xs leading-5 text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
        Access is protected by your assigned role and school permissions.
      </p>
    </form>
  );
}
