import { useEffect, useState } from 'react';

/**
 * Tiny hash-based router (no react-router dependency).
 * Routes: /dashboard /predictions /historical /explorer /models /alerts /settings
 */
export type RouteId =
  | 'dashboard'
  | 'predictions'
  | 'historical'
  | 'explorer'
  | 'models'
  | 'alerts'
  | 'settings';

export function useRoute(): [RouteId, (r: RouteId) => void] {
  const [route, setRoute] = useState<RouteId>(() => parseHash());

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = (r: RouteId) => {
    window.location.hash = `/${r}`;
  };

  return [route, navigate];
}

function parseHash(): RouteId {
  const h = window.location.hash.replace(/^#\/?/, '');
  const valid: RouteId[] = [
    'dashboard',
    'predictions',
    'historical',
    'explorer',
    'models',
    'alerts',
    'settings',
  ];
  return (valid.includes(h as RouteId) ? h : 'dashboard') as RouteId;
}
