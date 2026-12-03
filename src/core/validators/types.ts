/** Resultado de um validador: nunca compara texto exato, sempre o estado. */
export interface ValidatorResult {
  passed: boolean;
  /** Feedback em português quando falha (vazio quando passa). */
  message: string;
  /** Conceito exercitado: o feedback linka a página do manual. */
  concept?: string;
  /** A falha é um erro comum conhecido (o jogador fez algo, mas do jeito errado). */
  mistake?: true;
}

export const pass = (concept?: string): ValidatorResult =>
  concept ? { passed: true, message: '', concept } : { passed: true, message: '' };

export const fail = (message: string, concept?: string): ValidatorResult =>
  concept ? { passed: false, message, concept } : { passed: false, message };

/** Falha por um erro comum previsto no conteúdo (`commonMistakes`). */
export const mistake = (message: string, concept?: string): ValidatorResult => ({
  ...fail(message, concept),
  mistake: true,
});

/** Troca `{chave}` pelos valores; chaves desconhecidas ficam como estão. */
export function interpolate(
  template: string,
  params: Readonly<Record<string, string | number | undefined>>,
): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const value = params[key];
    return value === undefined ? whole : String(value);
  });
}
