import { useCallback, useEffect, useState } from 'react';

/** Hash routes, so a reload keeps the selected case without the server ever seeing it in a URL path. */
export type Route =
  | { view: 'queue'; code: string | null }
  | { view: 'draft'; code: string }
  /** `ask`: a question to send on arrival; `draft`: text to put in the question box without sending. */
  | { view: 'ask'; ask?: string; draft?: string }
  /** `q`: a search to run on arrival. */
  | { view: 'library'; q?: string }
  | { view: 'team' }
  /** Emergency only, by direct link: restore the keys from the organization's recovery kit. */
  | { view: 'recovery' };

function parse(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const params = new URLSearchParams(query);
  const text = (key: string) => params.get(key)?.trim() || undefined;
  const [, kind, code, sub] = path.split('/');
  if (kind === 'ask') return { view: 'ask', ask: text('ask'), draft: text('draft') };
  if (kind === 'library') return { view: 'library', q: text('q') };
  if (kind === 'team') return { view: 'team' };
  if (kind === 'recovery') return { view: 'recovery' };
  if (kind === 'case' && code) return sub === 'draft' ? { view: 'draft', code } : { view: 'queue', code };
  return { view: 'queue', code: null };
}

const withQuery = (path: string, params: Record<string, string | undefined>) => {
  const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  return query ? `${path}?${query}` : path;
};

export function format(route: Route): string {
  if (route.view === 'ask') return withQuery('#/ask', { ask: route.ask, draft: route.draft });
  if (route.view === 'library') return withQuery('#/library', { q: route.q });
  if (route.view === 'team') return '#/team';
  if (route.view === 'recovery') return '#/recovery';
  if (route.view === 'draft') return `#/case/${route.code}/draft`;
  return route.code ? `#/case/${route.code}` : '#/';
}

/** Drops a consumed intent (?ask=, ?q=) from the address without a navigation, so a reload does not repeat it. */
export function settleRoute(route: Route): void {
  history.replaceState(history.state, '', format(route));
}

export function useRoute(): [Route, (route: Route) => void] {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parse(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const navigate = useCallback((next: Route) => {
    location.hash = format(next);
  }, []);
  return [route, navigate];
}
