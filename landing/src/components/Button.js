const base =
  "inline-flex items-center justify-center gap-2 rounded-[10px] font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98]";

const sizes = {
  sm: "h-9 px-4 text-[14px]",
  lg: "h-12 px-5 text-[15px]",
};

const variants = {
  primary: "bg-leaf text-white hover:bg-leaf-hover",
  secondary: "bg-card text-ink border border-line-strong hover:bg-raised",
  light: "bg-night-ink text-night hover:bg-white",
  ghostNight: "bg-night-raised text-night-ink border border-night-line hover:bg-[#2e2b27]",
};

export default function Button({ href, variant = "primary", size = "lg", className = "", children, ...rest }) {
  const external = href?.startsWith("http");
  return (
    <a
      href={href}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...rest}
    >
      {children}
    </a>
  );
}
