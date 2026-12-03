import type { LucideIcon, LucideProps } from 'lucide-react';
import { forwardRef } from 'react';

/**
 * Prepzy Advantage "Progress" sidebar icon (rising line in a rounded square, from the design). Drawn in currentColor so it
 * follows the sidebar row's colour like the lucide icons around it, and takes the same props (size, strokeWidth, className).
 */
export const ProgressIcon = forwardRef<SVGSVGElement, LucideProps>(function ProgressIcon(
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
      viewBox="0 0 25 25"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...svgProps}
    >
      <path d="M2.5665 16.567L7.05789 12.3671L10.266 15.367L17.3239 8.76711M12.5221 8.16699H17.9665V13.2581M3.9665 23.567C2.4201 23.567 1.1665 22.3134 1.1665 20.767V3.96699C1.1665 2.42059 2.42011 1.16699 3.9665 1.16699H20.7665C22.3129 1.16699 23.5665 2.42059 23.5665 3.96699V20.767C23.5665 22.3134 22.3129 23.567 20.7665 23.567H3.9665Z" />
    </svg>
  );
}) as LucideIcon;
