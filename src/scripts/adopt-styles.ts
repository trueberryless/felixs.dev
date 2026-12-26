/**
 * Styles the document itself, for elements that outlive a page. The router
 * replaces everything in the head, stylesheets included.
 */
export function adoptStyles(css: string) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}
