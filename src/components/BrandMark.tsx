export function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle
          cx="16"
          cy="16"
          r="15"
          fill={light ? "#1f3d33" : "#132620"}
          stroke={light ? "#457363" : "#132620"}
          strokeWidth="1"
        />
        <path
          d="M11.5 19.5C9.5 19.5 8 18 8 16C8 14 9.5 12.5 11.5 12.5H15.5C17.5 12.5 19 14 19 16"
          stroke={light ? "#cfe3d8" : "#eae8df"}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M20.5 12.5C22.5 12.5 24 14 24 16C24 18 22.5 19.5 20.5 19.5H16.5C14.5 19.5 13 18 13 16"
          stroke={light ? "#8bc4ae" : "#cfe3d8"}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`font-display text-[21px] font-medium tracking-tight ${
          light ? "text-white" : "text-[#132620]"
        }`}
      >
        LendLoop
      </span>
    </span>
  );
}
