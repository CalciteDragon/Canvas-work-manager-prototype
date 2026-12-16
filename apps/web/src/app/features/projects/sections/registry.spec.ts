import { reflectComponentType } from '@angular/core';
import { SECTION_CAPABILITIES, displayNameOf, sectionCapabilityOf, sectionConfigRefusal, sectionKindOf, type SectionConfig } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import { SECTION_REGISTRY, definitionFor } from './registry';
import { ICON_NAMES } from '../../../shared/components/icon/icon';
import { PROJECT_PAGE_REGISTRY } from '../project-page-registry';

/**
 * Deliberately generic. Asserting each definition's default config against its own
 * section's schema would make this file import every section folder, so adding a type would
 * touch three places instead of two — and falsify the §30 claim the registry exists to
 * prove. That round trip belongs to the owning section's spec.
 */
describe('SECTION_REGISTRY (§29)', () => {
  // Slice 72 (L2-013, W1-012, W4-009): one SVG set; a page and a section type never share a mark,
  // and the Task List mark is a list, not a ticked box.
  it('names a mark from the shared icon set for every type, distinct from every page kind', () => {
    for (const { type, icon } of SECTION_REGISTRY) expect(ICON_NAMES as readonly string[], type).toContain(icon);
    const pageMarks = new Set<string>(PROJECT_PAGE_REGISTRY.map(({ icon }) => icon));
    for (const { type, icon } of SECTION_REGISTRY) {
      if (type !== 'reflections' && type !== 'todos') expect(pageMarks.has(icon), type).toBe(false);
    }
    expect(definitionFor('task-list')?.icon).toBe('task-list');
  });

  it('ships the §30 section types that exist', () => {
    expect(SECTION_REGISTRY.map((definition) => definition.type)).toEqual(['markdown', 'task-list', 'progress', 'reflections', 'timeline', 'recent-activity', 'todos', 'journal']);
  });

  it('gives every definition the members §29 pins', () => {
    for (const definition of SECTION_REGISTRY) {
      expect(definition.displayName.length).toBeGreaterThan(0);
      expect(definition.icon.length).toBeGreaterThan(0);
      expect(typeof definition.component).toBe('function');
      expect(typeof definition.createDefaultConfig()).toBe('object');
    }
  });

  it('creates a default config every type takes, so a new section is never refused (Slice 64)', () => {
    for (const definition of SECTION_REGISTRY) {
      expect(sectionConfigRefusal(definition.type, definition.createDefaultConfig() as SectionConfig), definition.type).toBeUndefined();
    }
  });

  it('keeps every display name in step with the contracts default', () => {
    // `displayName` stays a field here — it is what a designer edits and what Quick add
    // renders. This is the guard, not a second definition: the next type whose name the
    // derivation cannot produce fails here, at the moment it is added, rather than surfacing
    // later as a section the registry and the frame call different things.
    for (const definition of SECTION_REGISTRY) {
      expect(definition.displayName).toBe(displayNameOf(definition.type));
    }
  });

  it('gives every registered type exactly one contracts capability, and declares no unregistered one', () => {
    // Adding a type means declaring what removing it leaves worth recovering. Without an entry
    // the domain treats the type as unknown content and keeps its tombstones visible.
    for (const definition of SECTION_REGISTRY) {
      expect(sectionCapabilityOf(definition.type), definition.type).toBeDefined();
      expect(definition.kind).toBe(sectionKindOf(definition.type));
    }
    expect(Object.keys(SECTION_CAPABILITIES).sort()).toEqual(SECTION_REGISTRY.map(({ type }) => type).sort());
  });

  it('keeps every type unique, so a lookup is unambiguous', () => {
    const types = SECTION_REGISTRY.map((definition) => definition.type);

    expect(new Set(types).size).toBe(types.length);
  });

  it('answers undefined for a type nothing registers', () => {
    // A real state: `data.json` is hand-editable and outlives any one registry.
    expect(definitionFor('calendar')).toBeUndefined();
    expect(definitionFor('timeline')?.displayName).toBe('Timeline');
    expect(definitionFor('markdown')?.displayName).toBe('Markdown');
    // Retired at schema version 6 (Slice 63): no stored document holds one, and none can be created.
    expect(definitionFor('rich-text')).toBeUndefined();
    expect(definitionFor('sub-projects')).toBeUndefined();
  });

  it('marks only Task List as reporting a header summary, and every marked type declares the input (Slice 79, L4-023)', () => {
    // A frame sets `reportSummary` only on a marked type; an undeclared input would be NG0303.
    expect(SECTION_REGISTRY.filter((definition) => definition.summary).map(({ type }) => type)).toEqual(['task-list']);
    for (const definition of SECTION_REGISTRY) {
      const inputs = reflectComponentType(definition.component)!.inputs.map(({ propName }) => propName);
      expect(inputs.includes('reportSummary'), definition.type).toBe(definition.summary === true);
    }
  });

  it('marks only Task List as taking an arrival, and every marked type declares its three inputs (Slice 82.1, R2.2)', () => {
    expect(SECTION_REGISTRY.filter((definition) => definition.arrival).map(({ type }) => type)).toEqual(['task-list']);
    for (const definition of SECTION_REGISTRY) {
      const inputs = reflectComponentType(definition.component)!.inputs.map(({ propName }) => propName);
      for (const name of ['arrival', 'reportArrival', 'arrivalMayMove']) expect(inputs.includes(name), `${definition.type} ${name}`).toBe(definition.arrival === true);
    }
  });
});

it('config types declare a prose key their default holds', () => {
  for (const definition of SECTION_REGISTRY) {
    const capability = sectionCapabilityOf(definition.type)!;
    if (capability.recovery === 'config') {
      expect(Object.keys(definition.createDefaultConfig() as object)).toContain(capability.proseKey);
    }
  }
});
