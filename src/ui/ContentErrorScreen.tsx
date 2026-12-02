import type { ContentIssue } from '@core/content/validateContent';

/** Mostrada quando algum JSON de /content é inválido: aponta arquivo e problema. */
export function ContentErrorScreen({ issues }: { issues: readonly ContentIssue[] }) {
  return (
    <div className="content-errors" role="alert">
      <h1>Conteúdo inválido</h1>
      <p>
        {issues.length} problema(s) em <code>/content</code>. Corrija e salve: a página recarrega
        sozinha. Também dá para conferir com <code>npm run validate:content</code>.
      </p>
      <ul>
        {issues.map((issue, i) => (
          <li key={i}>
            <code>{issue.file}</code>
            <span>{issue.message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
