import type { CSSProperties } from "react";
import type { SimpleIcon } from "simple-icons";

const brandColors = new Map([
  ["express", "9362dc"],
  ["github", "8e52d6"],
  ["jsonwebtokens", "dd416e"],
  ["mdx", "de9630"],
  ["nextdotjs", "4377e4"],
  ["openjdk", "df5c37"],
  ["prisma", "6279d4"],
  ["razorpay", "287beb"],
  ["shadcnui", "c65793"],
  ["x", "248dbd"],
]);

export function BrandIcon({ icon, size = 17 }: { icon: SimpleIcon; size?: number }) {
  const style: CSSProperties & { "--brand-color": string } = {
    "--brand-color": `#${brandColors.get(icon.slug) ?? icon.hex}`,
  };

  return (
    <svg className="brand-icon" viewBox="0 0 24 24" width={size} height={size} fill="currentColor" style={style} aria-hidden="true">
      <path d={icon.path} />
    </svg>
  );
}
