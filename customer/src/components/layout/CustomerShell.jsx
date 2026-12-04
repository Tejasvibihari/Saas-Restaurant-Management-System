export default function CustomerShell({ children }) {
  return (
    <div
      className="min-h-screen px-4 py-6 sm:px-6 sm:py-8"
      style={{
        backgroundColor: "var(--cust-background)",
        color: "var(--cust-text)",
      }}
    >
      <main className="mx-auto flex w-full max-w-xl flex-col gap-5">
        {children}
      </main>
    </div>
  );
}
