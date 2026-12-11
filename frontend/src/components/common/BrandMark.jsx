export default function BrandMark({ className = "h-8 w-8" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <circle cx="24" cy="24" r="23" stroke="currentColor" strokeOpacity="0.2" />
      <path
        d="M31.5 14.5c-6.4 1.6-11.2 8-11.2 14.4 0 1 .1 1.9.3 2.8C16.2 29.2 13.5 24.6 13.5 19.4c0-6.7 5.4-12.1 12.1-12.1 2.8 0 5.3.9 7.3 2.4z"
        fill="currentColor"
      />
      <circle cx="35.5" cy="13.5" r="1.4" fill="#c4a574" />
    </svg>
  );
}
