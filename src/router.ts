import { useEffect, useState } from 'react';

export type TabRoute = 'today' | 'plans' | 'history' | 'settings';
export type AppRoute =
  | TabRoute
  | 'runner/workout'
  | 'runner/rehab'
  | 'runner/acute'
  | 'settlement';

const VALID_ROUTES: readonly AppRoute[] = [
  'today',
  'plans',
  'history',
  'settings',
  'runner/workout',
  'runner/rehab',
  'runner/acute',
  'settlement',
];

export function isTabRoute(route: AppRoute): route is TabRoute {
  return (
    route === 'today' ||
    route === 'plans' ||
    route === 'history' ||
    route === 'settings'
  );
}

export function parseHashRoute(hash: string): AppRoute {
  const cleaned = hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if ((VALID_ROUTES as readonly string[]).includes(cleaned)) {
    return cleaned as AppRoute;
  }
  return 'today';
}

export function navigateTo(route: AppRoute, options?: { replace?: boolean }): void {
  const target = `#/${route}`;
  if (typeof window !== 'undefined' && window.location.hash !== target) {
    if (options?.replace) {
      window.location.replace(target);
    } else {
      window.location.hash = target;
    }
  }
}

export function useHashRoute(): [AppRoute, (route: AppRoute) => void] {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseHashRoute(typeof window !== 'undefined' ? window.location.hash : '#/today'),
  );

  useEffect(() => {
    if (!window.location.hash) {
      window.location.replace('#/today');
    }
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return [route, navigateTo];
}
