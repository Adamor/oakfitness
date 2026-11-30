import Image from "next/image";

/**
 * The Oak Fitness logo, cut from the canvas screenshots.
 * `onDark` uses the version without the black outline, for the coach nav bar.
 * Swap in a high-resolution logo file in public/brand/ when you have one.
 */
export function Logo({ onDark = false, className }: { onDark?: boolean; className?: string }) {
  return onDark ? (
    <Image
      src="/brand/oak-logo-dark.png"
      alt="Oak Fitness"
      width={164}
      height={58}
      priority
      className={className}
    />
  ) : (
    <Image
      src="/brand/oak-logo-light.png"
      alt="Oak Fitness"
      width={155}
      height={60}
      priority
      className={className}
    />
  );
}
