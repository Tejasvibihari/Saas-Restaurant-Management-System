import BrandLogo from "../../../components/ui/BrandLogo";
import DashboardCard from "../../../components/ui/DashboardCard";
import ThemeToggle from "../../../components/ui/ThemeToggle";
import { APP_NAME } from "../../../config/brand";
import LoginForm from "../components/LoginForm";
import useLogin from "../hooks/useLogin";

export default function LoginPage() {
  const { login } = useLogin();

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-app px-4 py-10 sm:px-6">
      <ThemeToggle className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6" />

      {/* Soft ambient glow behind the card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-20%] h-[520px] w-[820px] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
        style={{
          background:
            "radial-gradient(closest-side, color-mix(in srgb, var(--color-accent) 16%, transparent), transparent)",
        }}
      />

      <DashboardCard
        as="section"
        padding="lg"
        aria-labelledby="login-title"
        className="w-full max-w-[420px] animate-rise"
      >
        {/* Faint top-edge highlight */}
        <div
          aria-hidden="true"
          className="absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-primary/20 to-transparent"
        />

        <header className="mb-8 flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <BrandLogo />
            <span className="text-[15px] font-semibold text-primary">
              {APP_NAME}
            </span>
          </div>
          <div className="space-y-1.5">
            <h1
              id="login-title"
              className="text-[26px] font-semibold leading-tight text-primary"
            >
              Sign in to your account
            </h1>
            <p className="text-sm leading-relaxed text-secondary">
              Use your email, password and staff PIN to continue.
            </p>
          </div>
        </header>

        <LoginForm onSubmit={login} />
      </DashboardCard>
    </main>
  );
}
