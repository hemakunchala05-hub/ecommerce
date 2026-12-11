import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

const STARS = [
  { top: "8%", left: "12%", size: 3, delay: "0s", color: "#c4a574" },
  { top: "18%", left: "78%", size: 2, delay: "1.2s", color: "#b8a9c4" },
  { top: "42%", left: "6%", size: 2, delay: "2.4s", color: "#c9a39a" },
  { top: "62%", left: "88%", size: 3, delay: "0.6s", color: "#c4a574" },
  { top: "74%", left: "22%", size: 2, delay: "1.8s", color: "#8a9a84" },
  { top: "28%", left: "48%", size: 1.5, delay: "3s", color: "#dcc9a3" },
];

export default function SparkleField({ className = "" }) {
  const reduced = usePrefersReducedMotion();

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      {STARS.map((star, i) => (
        <span
          key={i}
          className={reduced ? "absolute rounded-full opacity-50" : "sparkle absolute rounded-full"}
          style={{
            top: star.top,
            left: star.left,
            width: star.size,
            height: star.size,
            background: star.color,
            animationDelay: reduced ? undefined : star.delay,
          }}
        />
      ))}
    </div>
  );
}
