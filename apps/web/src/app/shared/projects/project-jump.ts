import { Directive, effect, inject } from '@angular/core';
import { PRIMARY_OUTLET, Router, RouterLink, type UrlTree } from '@angular/router';

function projectPage(url: UrlTree): readonly string[] | null {
  const parts = url.root.children[PRIMARY_OUTLET]?.segments.map((segment) => segment.path);
  if (parts?.[0] !== 'projects' || parts.length < 2) return null;
  // Home is reachable with or without the explicit /pages/home suffix.
  return parts.length === 4 && parts[2] === 'pages' && parts[3] === 'home' ? parts.slice(0, 2) : parts;
}

export function isSameProjectPageJump(current: UrlTree, target: UrlTree): boolean {
  const from = projectPage(current);
  const to = projectPage(target);
  // An Open source link changes the anchor, not the page. A task detail is a different
  // state: keep its Back step even when the canvas underneath is the same.
  return from !== null && to !== null
    && from.length === to.length && from.every((part, i) => part === to[i])
    && current.queryParamMap.keys.length === target.queryParamMap.keys.length
    && current.queryParamMap.keys.every((key) => {
      const existing = current.queryParamMap.getAll(key);
      const arriving = target.queryParamMap.getAll(key);
      return existing.length === arriving.length && existing.every((value, i) => value === arriving[i]);
    });
}

/** A page/section shortcut keeps its real href, but does not add a Back step for the same page. */
@Directive({ selector: 'a[routerLink][appProjectJump]' })
export class ProjectJump {
  private readonly link = inject(RouterLink, { self: true });
  private readonly router = inject(Router);

  constructor() {
    effect(() => {
      const here = this.router.lastSuccessfulNavigation()?.finalUrl;
      const there = this.link.urlTree;
      this.link.replaceUrl = here !== undefined && there !== null && isSameProjectPageJump(here, there);
    });
  }
}
