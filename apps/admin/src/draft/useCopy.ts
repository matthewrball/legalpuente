import { useEffect, useRef, useState } from 'react';

export type CopyState = 'idle' | 'copied' | 'failed';

/**
 * Clipboard write with a short-lived confirmation. The text goes only to this computer's clipboard. With
 * `html`, rich editors (Word, Docs) get the formatted version and plain fields the text.
 */
export function useCopy(): [CopyState, (text: string, html?: string) => void] {
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = (text: string, html?: string) => {
    clearTimeout(timer.current);
    const write =
      html && typeof ClipboardItem !== 'undefined'
        ? navigator.clipboard.write([
            new ClipboardItem({
              'text/plain': new Blob([text], { type: 'text/plain' }),
              'text/html': new Blob([html], { type: 'text/html' }),
            }),
          ])
        : navigator.clipboard.writeText(text);
    write.then(
      () => setState('copied'),
      () => setState('failed'),
    );
    timer.current = window.setTimeout(() => setState('idle'), 2400);
  };
  return [state, copy];
}
