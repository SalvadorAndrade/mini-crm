// Neutral portfolio marks shared with docs/architecture/assets/.
import Image from "next/image";

const MARKS = {
  horizontal: { src: "/brand/mini-crm-logo.svg", width: 360, height: 72 },
  square: { src: "/brand/mini-crm-mark.svg", width: 72, height: 72 },
} as const;

export function BrandLogo({ variant = "horizontal", className }: { variant?: keyof typeof MARKS; className?: string }) {
  const mark = MARKS[variant];
  return <Image src={mark.src} width={mark.width} height={mark.height} alt="Mini CRM" className={className} unoptimized priority />;
}
