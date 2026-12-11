import { Terminal } from "lucide-react";
import Link from "next/link";

export function Brand({ name, onClick }: { name: string; onClick?: () => void }) {
  return (
    <Link href="/" className="brand" onClick={onClick}>
      <span className="brand-mark"><Terminal size={17} strokeWidth={2.3} aria-hidden /></span>
      <span>{name}</span>
    </Link>
  );
}
