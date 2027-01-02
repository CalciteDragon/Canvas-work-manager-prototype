import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender,
  computed, inject, input, output, signal, viewChild,
} from '@angular/core';

interface EmojiChoice { readonly glyph: string; readonly name: string; readonly keywords: string; }
interface EmojiGroup { readonly name: string; readonly choices: readonly EmojiChoice[]; }
const choice = (glyph: string, name: string, keywords = ''): EmojiChoice => ({ glyph, name, keywords });

/** Common project icons, searchable locally; a custom field also accepts standard emoji sequences. */
const GROUPS: readonly EmojiGroup[] = [
  { name: 'Work & planning', choices: [
    choice('📁', 'Folder', 'project files organizer'), choice('📄', 'Page', 'document notes'),
    choice('🧩', 'Puzzle piece', 'work item task challenge'), choice('📌', 'Pushpin', 'pin important'),
    choice('🗓️', 'Calendar', 'schedule dates events'), choice('✅', 'Check mark', 'done complete checklist'),
    choice('📝', 'Memo', 'notes writing list'), choice('📚', 'Books', 'study learning school'),
    choice('🎯', 'Target', 'goal focus aim'), choice('📈', 'Chart increasing', 'progress growth statistics'),
    choice('💼', 'Briefcase', 'business job work'), choice('🧭', 'Compass', 'direction roadmap planning'),
    choice('⏰', 'Alarm clock', 'time deadline reminder'), choice('🗂️', 'Card index dividers', 'organize archive'),
  ] },
  { name: 'Creative & technical', choices: [
    choice('🚀', 'Rocket', 'launch space startup ship'), choice('💻', 'Laptop', 'computer code software development'),
    choice('🛠️', 'Hammer and wrench', 'tools build repair engineering'), choice('⚙️', 'Gear', 'settings engineering machine'),
    choice('🎮', 'Video game', 'gaming game dev controller'), choice('🎨', 'Artist palette', 'art design creative'),
    choice('🖌️', 'Paintbrush', 'art illustration drawing'), choice('🎵', 'Musical note', 'music sound audio'),
    choice('🎬', 'Clapper board', 'film video movie'), choice('📷', 'Camera', 'photo photography'),
    choice('💡', 'Light bulb', 'idea invention insight'), choice('🤖', 'Robot', 'ai agent robotics automation'),
    choice('🧪', 'Test tube', 'science experiment test'), choice('🔬', 'Microscope', 'research lab science'),
    choice('🧱', 'Brick', 'build block construction'), choice('🌐', 'Globe with meridians', 'web internet network'),
  ] },
  { name: 'Everyday & hobbies', choices: [
    choice('🏠', 'House', 'home personal family'), choice('🚗', 'Car', 'drive vehicle transport'),
    choice('✈️', 'Airplane', 'travel flight trip'), choice('🗺️', 'World map', 'travel explore geography'),
    choice('💰', 'Money bag', 'budget finance savings'), choice('🛒', 'Shopping cart', 'groceries shop'),
    choice('🍕', 'Pizza', 'food meal dinner'), choice('☕', 'Hot beverage', 'coffee tea break'),
    choice('🍳', 'Cooking', 'food recipe meal'), choice('🏃', 'Running', 'exercise fitness training'),
    choice('🧗', 'Climbing', 'parkour exercise sport'), choice('⚽', 'Soccer ball', 'sport football game'),
    choice('🎧', 'Headphones', 'audio music listening'), choice('🎸', 'Guitar', 'music instrument'),
    choice('🐶', 'Dog face', 'pet animal puppy'), choice('💪', 'Flexed biceps', 'training strength fitness'),
  ] },
  { name: 'Nature & places', choices: [
    choice('🌱', 'Seedling', 'plant growth garden'), choice('🌿', 'Herb', 'nature garden leaf'),
    choice('🌳', 'Tree', 'forest nature'), choice('🌻', 'Sunflower', 'flower garden'),
    choice('🌊', 'Ocean wave', 'water sea beach'), choice('🌄', 'Sunrise over mountains', 'outdoors mountains'),
    choice('☀️', 'Sun', 'sunshine weather'), choice('🌙', 'Crescent moon', 'night sleep'),
    choice('⭐', 'Star', 'favorite highlight'), choice('🌈', 'Rainbow', 'color pride weather'),
    choice('🔥', 'Fire', 'hot energy passion'), choice('❄️', 'Snowflake', 'winter cold'),
    choice('🐱', 'Cat face', 'pet animal kitten'), choice('🦋', 'Butterfly', 'nature transformation'),
  ] },
  { name: 'People & ideas', choices: [
    choice('👤', 'Person', 'personal user'), choice('👥', 'People', 'team group friends'),
    choice('🤝', 'Handshake', 'team partnership collaboration'), choice('💬', 'Speech balloon', 'chat conversation'),
    choice('🧠', 'Brain', 'thinking learning mind'), choice('❤️', 'Heart', 'love health favorite'),
    choice('🎉', 'Party popper', 'celebration fun success'), choice('🏆', 'Trophy', 'win achievement award'),
    choice('🔒', 'Locked', 'private security'), choice('🔑', 'Key', 'access important'),
    choice('⚡', 'High voltage', 'energy speed lightning'), choice('🔍', 'Magnifying glass', 'search investigate research'),
    choice('📣', 'Megaphone', 'announcement marketing'), choice('🎁', 'Wrapped gift', 'present holiday'),
  ] },
];

const OPTIONS = GROUPS.flatMap(({ choices }) => choices);

// The string property validates a full standardized emoji sequence, rather than accepting any
// grapheme containing a pictograph. A lone emoji component (e.g. skin tone) is not an icon.
const standardEmoji = (() => {
  try { return new RegExp('^\\p{RGI_Emoji}$', 'v'); }
  catch { return null; } // Older engines still offer all listed emoji.
})();
const aloneComponent = /^\p{Emoji_Component}$/u;

/** Returns a standard single emoji or null, accepting conventional text-default variants as emoji. */
export const customEmojiOf = (input: string): string | null => {
  const value = input.trim();
  if (!value || aloneComponent.test(value)) return null;
  if (standardEmoji === null) return OPTIONS.some(({ glyph }) => glyph === value) ? value : null;
  if (standardEmoji.test(value)) return value;
  const variation = value + '\uFE0F';
  return standardEmoji.test(variation) ? variation : null;
};

let nextPicker = 0;

/** Inline, draft-only emoji selection. The containing Details form owns persistence and discard. */
@Component({
  selector: 'app-project-emoji-picker',
  templateUrl: './project-emoji-picker.html',
  styleUrl: './project-emoji-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectEmojiPicker {
  readonly value = input<string | null>(null);
  readonly fallback = input.required<string>();
  readonly pending = input(false);
  readonly picked = output<string | null>();
  readonly open = signal(false);
  readonly search = signal('');
  readonly custom = signal('');
  readonly invalidCustom = signal(false);
  readonly customError = standardEmoji === null ? 'Choose a listed emoji in this browser.' : 'Enter one standard emoji, not text.';
  readonly pickerId = `project-emoji-picker-${++nextPicker}`;
  readonly customId = `${this.pickerId}-custom`;
  readonly errorId = `${this.customId}-error`;
  readonly shown = computed(() => this.value() ?? this.fallback());
  readonly currentName = computed(() => this.value() === null ? 'default icon'
    : OPTIONS.find(({ glyph }) => glyph === this.value())?.name ?? `custom icon ${this.value()}`);
  readonly groups = computed(() => {
    const terms = this.search().trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return GROUPS.map((group) => ({
      name: group.name,
      choices: group.choices.filter((option) => {
        const haystack = `${group.name} ${option.name} ${option.keywords} ${option.glyph}`.toLocaleLowerCase();
        return terms.every((term) => haystack.includes(term));
      }),
    })).filter(({ choices }) => choices.length);
  });
  private readonly opener = viewChild.required<ElementRef<HTMLButtonElement>>('opener');
  private readonly searchField = viewChild<ElementRef<HTMLInputElement>>('searchField');
  private readonly injector = inject(Injector);
  private destroyed = false;

  constructor() { inject(DestroyRef).onDestroy(() => { this.destroyed = true; }); }

  toggle(): void {
    if (this.pending()) return;
    if (this.open()) { this.closeIfOpen(); return; }
    this.search.set(''); this.custom.set(''); this.invalidCustom.set(false);
    this.open.set(true);
    afterNextRender(() => {
      if (!this.destroyed && this.open() && !this.pending()) this.searchField()?.nativeElement.focus();
    }, { injector: this.injector });
  }

  /** Escape in Details closes the inline picker first (including after Tab leaves its subtree). */
  closeIfOpen(): boolean {
    if (!this.open()) return false;
    if (this.pending()) return true;
    this.open.set(false);
    afterNextRender(() => {
      if (!this.destroyed && !this.open() && !this.pending()) this.opener().nativeElement.focus();
    }, { injector: this.injector });
    return true;
  }

  setSearch(event: Event): void {
    if (!this.pending()) this.search.set((event.target as HTMLInputElement).value);
  }

  setCustom(event: Event): void {
    if (this.pending()) return;
    this.custom.set((event.target as HTMLInputElement).value);
    this.invalidCustom.set(false);
  }

  choose(icon: string | null): void {
    if (this.pending() || !this.open()) return;
    this.picked.emit(icon);
    this.closeIfOpen();
  }

  chooseCustom(): void {
    if (this.pending() || !this.open()) return;
    const icon = customEmojiOf(this.custom());
    if (icon === null) { this.invalidCustom.set(true); return; }
    this.choose(icon);
  }

  searchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); }
  }

  customKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault(); event.stopPropagation();
      if (!event.isComposing && event.keyCode !== 229) this.chooseCustom();
    }
  }

  keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && (event.isComposing || event.keyCode === 229)) { event.stopPropagation(); return; }
    if (event.key === 'Escape' && this.closeIfOpen()) {
      event.preventDefault(); event.stopPropagation();
    }
  }
}
