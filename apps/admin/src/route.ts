import { useCallback, useEffect, useState } from 'react';

/** Hash routes, so a reload keeps the selected case without the server ever seeing it in a URL path. */
export type Route =
  | { view: 'queue'; code: string | null }
  | { view: 'draft'; code: string }
  | { view: 'library' }
  | { view: 'team' };

function parse(hash: string): Route {
  const [, kind, code, sub] = hash.replace(/^#/, '').split('/');
  if (kind === 'library') return { view: 'library' };
  if (kind === 'team') return { view: 'team' };
  if (kind === 'case' && code) return sub === 'draft' ? { view: 'draft', code } : { view: 'queue', code };
  return { view: 'queue', code: null };
}

export function format(route: Route): string {
  if (route.view === 'library') return '#/library';
  if (route.view === 'team') return '#/team';
  if (route.view === 'draft') return `#/case/${route.code}/draft`;
  return route.code ? `#/case/${route.code}` : '#/';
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
