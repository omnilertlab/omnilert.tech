/**
 * Type declaration for importing .woff2 font files as URL strings.
 *
 * Used only by src/app/layout.tsx to preload the two latin variable fonts
 * (see the comment there). Next's webpack asset loader resolves the import
 * to the hashed public URL at build time; this declaration tells tsc the
 * import is a string.
 */
declare module "*.woff2" {
  const src: string;
  export default src;
}
