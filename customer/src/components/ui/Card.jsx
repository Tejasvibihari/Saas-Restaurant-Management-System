import cx from "../../lib/cx";

export default function Card({ className = "", style, children }) {
  return (
    <section
      className={cx(
        "rounded-3xl border border-black/10 p-6 shadow-sm",
        className,
      )}
      style={{ backgroundColor: "var(--cust-surface)", ...style }}
    >
      {children}
    </section>
  );
}
