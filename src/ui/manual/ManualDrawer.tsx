import type { Concept, Track } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { conceptTeacher, seenConcepts } from '@core/progression';
import { useManual } from '@state/manualStore';
import { useMissions } from '@state/missionStore';
import { useProgress } from '@state/progressStore';
import { useEffect, useMemo, useRef } from 'react';
import { TRACK_LABEL, TRACK_ORDER } from '../labels';
import { RichText } from '../RichText';

interface Entry {
  concept: Concept;
  track: Track;
  /** Título da missão que ensina (para os conceitos ainda não vistos). */
  teacher: string;
}

/** Conceitos na ordem do currículo (a ordem das missões), agrupados por trilha. */
function manualEntries(content: GameContent): Map<Track, Entry[]> {
  const groups = new Map<Track, Entry[]>();
  const added = new Set<string>();
  for (const mission of content.missions) {
    for (const id of mission.teaches) {
      const concept = content.concepts.get(id);
      if (!concept || added.has(id)) continue;
      added.add(id);
      const teacher = conceptTeacher(content, id) ?? mission;
      const list = groups.get(teacher.track) ?? [];
      list.push({ concept, track: teacher.track, teacher: teacher.title });
      groups.set(teacher.track, list);
    }
  }
  return groups;
}

/**
 * Manual do Técnico: gaveta à direita das telas focadas. Mostra só o que o
 * jogador já viu (missões concluídas ou abertas agora); o resto aparece como
 * "???" com a missão que ensina.
 */
export function ManualDrawer({ content }: { content: GameContent }) {
  const isOpen = useManual((s) => s.isOpen);
  const conceptId = useManual((s) => s.conceptId);
  const show = useManual((s) => s.show);
  const close = useManual((s) => s.close);
  const progress = useProgress((s) => s.progress);
  const open = useMissions((s) => s.open);
  const seen = useMemo(
    () => seenConcepts(content, progress, [open.workstation, open.rack]),
    [content, progress, open],
  );
  const groups = useMemo(() => manualEntries(content), [content]);
  const heading = useRef<HTMLHeadingElement>(null);

  // Ao abrir ou trocar de página, o foco vai para o título (teclado e leitor de tela).
  useEffect(() => {
    if (isOpen) heading.current?.focus();
  }, [isOpen, conceptId]);

  if (!isOpen) return null;
  const page = conceptId ? content.concepts.get(conceptId) : undefined;

  return (
    <aside
      className="manual"
      aria-label="Manual do Técnico"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          close();
        }
      }}
    >
      <header className="manual-head">
        {page && (
          <button
            type="button"
            className="manual-back"
            onClick={() => {
              show(null);
            }}
          >
            ◀ Índice
          </button>
        )}
        <h2 ref={heading} tabIndex={-1}>
          {page ? page.title : '📖 Manual do Técnico'}
        </h2>
        <button
          type="button"
          className="manual-close"
          onClick={close}
          aria-label="Fechar o manual"
          title="Fechar (Esc)"
        >
          ✕
        </button>
      </header>
      <div className="manual-scroll">
        {page ? (
          seen.has(page.id) ? (
            <ConceptPage concept={page} />
          ) : (
            <p className="manual-locked">
              Você ainda não viu este assunto. Ele aparece em “
              {conceptTeacher(content, page.id)?.title ?? '…'}”.
            </p>
          )
        ) : (
          <>
            <p className="manual-intro">
              O que você já aprendeu fica aqui para consultar quando quiser.
            </p>
            {TRACK_ORDER.filter((track) => groups.has(track)).map((track) => (
              <section key={track} className="manual-group">
                <h3>{TRACK_LABEL[track]}</h3>
                <ul>
                  {(groups.get(track) ?? []).map(({ concept, teacher }) =>
                    seen.has(concept.id) ? (
                      <li key={concept.id}>
                        <button
                          type="button"
                          className="manual-entry"
                          onClick={() => {
                            show(concept.id);
                          }}
                        >
                          {concept.title}
                        </button>
                      </li>
                    ) : (
                      <li key={concept.id} className="manual-entry manual-entry--locked">
                        <span aria-hidden>???</span>
                        <small>Aprenda em: {teacher}</small>
                      </li>
                    ),
                  )}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
    </aside>
  );
}

function ConceptPage({ concept }: { concept: Concept }) {
  return (
    <article className="manual-page">
      {concept.summary.split('\n').map((line, i) => (
        <p key={i}>
          <RichText text={line} />
        </p>
      ))}
      <h3>Exemplo</h3>
      <pre className="manual-code">
        <code>{concept.example.code}</code>
      </pre>
      <p>
        <RichText text={concept.example.explanation} />
      </p>
      {concept.commonMistakes.length > 0 && (
        <>
          <h3>Erros comuns</h3>
          <ul className="manual-mistakes">
            {concept.commonMistakes.map(({ mistake, fix }) => (
              <li key={mistake}>
                <p>
                  ✗ <RichText text={mistake} />
                </p>
                <p>
                  ✓ <RichText text={fix} />
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}
