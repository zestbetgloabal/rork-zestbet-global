export type CodeKind = 'crew' | 'bet' | 'invalid';

/** Erkennt, was für ein Code eingegeben wurde. */
export function detectCode(input: string): { kind: CodeKind; code: string } {
  const code = input.toUpperCase().replace(/\s/g, '');
  if (code.startsWith('CREW')) return { kind: 'crew', code };
  const body = code.replace(/^ZEST-?/, '');
  if (body.length === 6) return { kind: 'bet', code };
  return { kind: 'invalid', code };
}
