/** Slice 85.5 step 1: the Lab-only alternatives each container layout control is drawn in, before design review. */
export type LabAlternative = 'a' | 'b' | 'c';

/** A state a specimen holds still for a capture; `null` leaves the real pseudo-classes in charge. */
export type LabForcedState = 'rest' | 'hover' | 'focus' | 'active' | 'disabled' | 'drag' | null;

/** The three alternatives, with the name the review set uses for each. */
export const LAB_ALTERNATIVES: readonly { id: LabAlternative; label: string }[] = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' },
];
