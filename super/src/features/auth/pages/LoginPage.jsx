import DashboardCard from "../../../components/ui/DashboardCard";
import LoginForm from "../components/LoginForm";
import useLogin from "../hooks/useLogin";

const APP_NAME = "Restaurant"; // TODO: replace with your product name

function LogoMark() {
  return (
    <div className="flex size-11 items-center justify-center rounded-2xl border border-subtle bg-card-2 text-accent">
      <svg
        className="size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M7 3v8a2 2 0 0 0 2 2v8" />
        <path d="M5 3v5M9 3v5" />
        <path d="M17 21V3c-2.2 1.2-3.5 3.7-3.5 7 0 2 .9 3 3.5 3" />
      </svg>
    </div>
  );
}

export default function LoginPage() {
  const { login } = useLogin();

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-app px-4 py-10 sm:px-6">
      {/* Soft ambient glow behind the card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-20%] h-[520px] w-[820px] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
        style={{
          background:
            "radial-gradient(closest-side, rgba(138,180,255,0.16), transparent)",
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
          className="absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-white/20 to-transparent"
        />

        <header className="mb-8 flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <LogoMark />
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
