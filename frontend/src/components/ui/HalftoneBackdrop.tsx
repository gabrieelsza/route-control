export function HalftoneBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden opacity-[0.16] halftone-animated"
      aria-hidden="true"
    >
      <div className="halftone-grid absolute inset-0" />
      <svg
        className="absolute -right-24 -top-24 w-[520px] h-[520px] opacity-60"
        viewBox="0 0 200 200"
        fill="none"
      >
        <defs>
          <pattern id="halftone-dots" x="0" y="0" width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="1.4" fill="#f9f4eb" />
          </pattern>
        </defs>
        <circle cx="100" cy="100" r="96" fill="url(#halftone-dots)" />
      </svg>
    </div>
  );
}
