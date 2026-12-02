/** Resultado de um validador: nunca compara texto exato, sempre o estado. */
export interface ValidatorResult {
  passed: boolean;
  /** Feedback em português quando falha (vazio quando passa). */
  message: string;
  /** Conceito exercitado: o feedback linka a página do manual. */
  concept?: string;
}

export const pass = (concept?: string): ValidatorResult =>
  concept ? { passed: true, message: '', concept } : { passed: true, message: '' };

export const fail = (message: string, concept?: string): ValidatorResult =>
  concept ? { passed: false, message, concept } : { passed: false, message };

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
