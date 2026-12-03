import localFont from 'next/font/local';

/*
 * My Books' handwritten note ("your Physics notebook"): Caveat Bold. Self-hosted (Latin woff2 from @fontsource/caveat
 * 5.2.8, SIL Open Font License) like the dashboard's journey fonts, so a build never depends on reaching Google Fonts.
 */
const caveat = localFont({
  src: '../../../../fonts/advantage/caveat-700.woff2',
  weight: '700',
  display: 'swap',
  variable: '--font-caveat-face',
});

/** `--font-caveat` is re-declared where the font variable exists, so the `font-caveat` token resolves to it. */
export default function MyBooksLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${caveat.variable} contents [--font-caveat:var(--font-caveat-face),'Caveat',cursive]`}>{children}</div>;
}
