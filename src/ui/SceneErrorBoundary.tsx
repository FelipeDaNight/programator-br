import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

/**
 * Se a cena 3D não abrir (navegador sem WebGL, aceleração de hardware
 * desligada, driver de vídeo antigo...), mostra o que fazer em vez de deixar o
 * jogo preso em "Carregando...".
 */
export class SceneErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Cena 3D falhou:', error, info.componentStack);
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="scene-error" role="alert">
        <div className="scene-error-box">
          <h1>Não foi possível abrir o escritório em 3D</h1>
          <p>
            O jogo usa o <strong>WebGL</strong>, o recurso do navegador que desenha gráficos 3D.
            Algumas coisas que costumam resolver:
          </p>
          <ol>
            <li>Atualize o navegador (Chrome, Edge ou Firefox).</li>
            <li>
              Ative a <strong>aceleração de hardware</strong> nas configurações do navegador e
              reinicie-o.
            </li>
            <li>Atualize o driver da placa de vídeo.</li>
          </ol>
          <button
            type="button"
            className="pause-play"
            onClick={() => {
              window.location.reload();
            }}
          >
            Tentar de novo
          </button>
          <details>
            <summary>Detalhes técnicos</summary>
            <code>{error.message}</code>
          </details>
        </div>
      </div>
    );
  }
}
