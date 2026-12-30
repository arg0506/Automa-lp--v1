import Image from "next/image";
import { cn } from "@/lib/cn";

type AutomaLogoProps = {
  size?: number;
  variant?: "auto" | "light" | "dark";
  alt?: string;
  priority?: boolean;
  className?: string;
};

/**
 * Supersampled transparent Automa brand mark.
 * Renders cleanly on any light, dark, or frosted surface with no blend-mode hacks.
 */
export default function AutomaLogo({
  size = 22,
  variant = "auto",
  alt = "",
  priority = false,
  className,
}: AutomaLogoProps) {
  const shared = cn("shrink-0 object-contain select-none", className);

  if (variant === "light") {
    return (
      <Image
        src="/automa-mark-light.png"
        alt={alt}
        width={size}
        height={size}
        priority={priority}
        unoptimized
        decoding="async"
        className={shared}
        style={{ width: size, height: size }}
      />
    );
  }

  if (variant === "dark") {
    return (
      <Image
        src="/automa-mark-dark.png"
        alt={alt}
        width={size}
        height={size}
        priority={priority}
        unoptimized
        decoding="async"
        className={shared}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <>
      <Image
        src="/automa-mark-dark.png"
        alt={alt}
        width={size}
        height={size}
        priority={priority}
        unoptimized
        decoding="async"
        className={cn(shared, "block dark:hidden")}
        style={{ width: size, height: size }}
      />
      <Image
        src="/automa-mark-light.png"
        alt={alt}
        width={size}
        height={size}
        unoptimized
        decoding="async"
        className={cn(shared, "hidden dark:block")}
        style={{ width: size, height: size }}
      />
    </>
  );
}
