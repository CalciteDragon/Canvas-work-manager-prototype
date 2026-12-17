import type { ActivatedRouteSnapshot } from '@angular/router';
import type { BreadcrumbItem } from '../../shared/components/breadcrumb/breadcrumb';
import type { PlaceProject, ProjectPlace } from './navigation-context';

const current = (label: string): BreadcrumbItem => ({ label, link: null });
const step = (project: PlaceProject): BreadcrumbItem => ({ label: project.name, link: ['/projects', project.id] });

/** The top-bar path for any routed page. Only ancestors are links. */
export function workspacePath(route: ActivatedRouteSnapshot, place: ProjectPlace | null): readonly BreadcrumbItem[] {
  const projectId = route.paramMap.get('projectId');
  if (projectId === null) {
    const title = route.title ?? 'Home';
    if (route.routeConfig?.path?.startsWith('settings/')) {
      return [{ label: 'Settings', link: '/settings' }, current(title.replace(/\s+[·—]\s+Settings$/, ''))];
    }
    return [current(title)];
  }
  if (place === null || place.projectId !== projectId) return [current('Project')];
  if (place.status === 'missing') {
    const label = place.missingReason === 'creation-undone' ? 'Creation undone'
      : place.missingReason === 'failed' ? "Couldn't load project" : 'Project not available';
    return [current(label)];
  }
  if (place.current?.id !== projectId || place.root === null) return [current('Project')];
  if (place.current.id !== place.root.id) return [...place.ancestors.map(step), current(place.current.name)];
  const page = place.pages.find(({ kind }) => kind === place.currentKind);
  return page === undefined ? [current(place.root.name)] : [step(place.root), current(page.label)];
}
