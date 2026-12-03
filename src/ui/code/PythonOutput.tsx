import type { GameContent } from '@core/content/validateContent';
import { explainPythonError, explainPythonOutcome } from '@core/pythonErrors';
import type { PythonOutcome, PythonResponse } from '@sim/python';
import { RichText } from '../RichText';

/** Saída de uma execução: print, traceback e a explicação em português. */
export function PythonOutput({
  outcome,
  content,
}: {
  outcome: PythonOutcome | null;
  content: GameContent;
}) {
  if (!outcome) {
    return <pre className="python-output python-output--empty">A saída aparece aqui.</pre>;
  }
  if (outcome.kind !== 'done') {
    return (
      <div className="python-output">
        <p className="python-explain">
          <RichText text={explainPythonOutcome(outcome, content.errorExplanations)} />
        </p>
      </div>
    );
  }
  const { stdout, error }: PythonResponse = outcome.response;
  return (
    <div className="python-output" role="log">
      {stdout && <pre>{stdout}</pre>}
      {error && (
        <>
          <pre className="python-traceback">{error.traceback}</pre>
          {explainPythonError(error, content.errorExplanations).map((line, i) => (
            <p key={i} className="python-explain">
              ↳ <RichText text={line} />
            </p>
          ))}
        </>
      )}
      {!stdout && !error && <pre className="python-output--empty">(nenhuma saída)</pre>}
    </div>
  );
}
