/** What a popper can be placed next to when there is no element. */
export interface ReferenceObject {
  clientWidth: number;
  clientHeight: number;
  getBoundingClientRect(): ClientRect;
}

export interface PositionerOptions {
  placement?: string;
  positionFixed?: boolean;
  eventsEnabled?: boolean;
  removeOnDestroy?: boolean;
  modifiers?: object;
  onCreate?(data: any): void;
  onUpdate?(data: any): void;
}

export default class Positioner {
  constructor(
    reference: Element | ReferenceObject,
    popper: HTMLElement,
    options?: PositionerOptions
  );

  reference: Element | ReferenceObject;

  popper: HTMLElement;

  options: PositionerOptions;

  /** Places the popper again, once per tick at most. */
  update(): void;

  /** The same in the next animation frame. */
  scheduleUpdate(): void;

  enableEventListeners(): void;

  disableEventListeners(): void;

  destroy(): void;
}
