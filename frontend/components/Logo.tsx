// The project mark: a shield (safety) with a route inside it. Keep it the same as app/icon.svg.
export default function Logo() {
  return (
    <>
      <svg width="38" height="38" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="logo-tile" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#3d7099" />
            <stop offset="1" stopColor="#244a68" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="9" fill="url(#logo-tile)" />
        <path
          d="M18 5 L28.5 8.8 V17.4 C28.5 23.6 24.1 28.4 18 31 C11.9 28.4 7.5 23.6 7.5 17.4 V8.8 Z"
          fill="#ffffff"
        />
        <path
          d="M13 25 C13 19.6 23 21.2 23 14.8"
          fill="none"
          stroke="#4f7f63"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="13" cy="25" r="2.3" fill="#4f7f63" />
        <circle cx="23" cy="13.6" r="2.7" fill="#2f5d80" />
      </svg>
      <span>RAPID</span>
    </>
  );
}
