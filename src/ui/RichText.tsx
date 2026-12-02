/** Texto do conteúdo com trechos entre crases (`ls`) mostrados como código. */
export function RichText({ text }: { text: string }) {
  return (
    <>{text.split('`').map((part, i) => (i % 2 === 1 ? <code key={i}>{part}</code> : part))}</>
  );
}
