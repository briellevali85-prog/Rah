export default function RihlaLogo({
  variant = "full",
  reversed = false,
  className = "",
}) {
  const source = variant === "mark"
    ? `/brand/rihla-mark${reversed ? "-reversed" : ""}.svg`
    : `/brand/rihla-logo${reversed ? "-reversed" : ""}.svg`;

  return (
    <span className={`rihla-logo rihla-logo--${variant}${className ? ` ${className}` : ""}`}>
      <img src={source} alt="RIHLA Global Logistics" />
    </span>
  );
}
