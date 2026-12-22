/** The roof-and-location mark. The name beside it is real text. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 34 38" aria-hidden="true" className={className}>
      <path className="fill-action" d="M17 37Q1 23 1 16A16 16 0 1 1 33 16Q33 23 17 37" />
      <path
        className="stroke-on-action"
        d="M8 17L17 9L26 17M13 15V23H21V15"
        strokeWidth="2.6"
        fill="none"
      />
    </svg>
  );
}
