import localFont from 'next/font/local';

/*
 * Progress' handwritten headings ("Your this week progress in numbers", "6-day streak!"): Caveat Bold, self-hosted like
 * My Books' (Latin woff2 from @fontsource/caveat 5.2.8, SIL Open Font License).
 */
const caveat = localFont({
  src: '../../../../fonts/advantage/caveat-700.woff2',
  weight: '700',
  display: 'swap',
  variable: '--font-caveat-face',
});

/** `--font-caveat` is re-declared where the font variable exists, so the `font-caveat` token resolves to it. */
export default function ProgressLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${caveat.variable} contents [--font-caveat:var(--font-caveat-face),'Caveat',cursive]`}>
      {children}
    </div>
  );
}
