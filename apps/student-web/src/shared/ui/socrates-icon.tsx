import type { LucideIcon, LucideProps } from 'lucide-react';
import { forwardRef } from 'react';

/**
 * Prepzy Advantage "Ask Socrates" sidebar icon (speech bubble with a sparkle, from the design). Drawn in currentColor so
 * it follows the sidebar row's colour like the lucide icons around it, and takes the same props (size, strokeWidth,
 * className).
 */
export const SocratesIcon = forwardRef<SVGSVGElement, LucideProps>(function SocratesIcon(
  { size = 24, strokeWidth = 2.33333, color = 'currentColor', ...rest },
  ref,
) {
  // lucide's own prop; not an SVG attribute.
  const svgProps = { ...rest };
  delete svgProps.absoluteStrokeWidth;
  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...svgProps}
    >
      <path d="M9.21659 23.3337C11.4433 24.4759 14.0047 24.7853 16.4393 24.2061C18.8739 23.6269 21.0216 22.1972 22.4953 20.1746C23.969 18.152 24.6719 15.6695 24.4773 13.1746C24.2826 10.6796 23.2033 8.33618 21.4337 6.5666C19.6641 4.79703 17.3207 3.71767 14.8257 3.52303C12.3308 3.32839 9.8483 4.03127 7.82571 5.505C5.80311 6.97873 4.37339 9.12641 3.79418 11.561C3.21497 13.9956 3.52435 16.557 4.66659 18.7837L2.33325 25.667L9.21659 23.3337Z" />
      <path d="M14 8.75L15.2833 11.9L18.4333 13.1833L15.2833 14.4667L14 17.6167L12.7167 14.4667L9.56665 13.1833L12.7167 11.9L14 8.75Z" />
    </svg>
  );
}) as LucideIcon;
