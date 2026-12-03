import type { GamepadBindings, KeyBindings, PlayerAction } from '../types/game';
import { TAG_TOUCH_ACTIONS, TAG_TOUCH_HOLD_MS, type TagTouchAction } from './tagTouchGestures';

export type TagAction = PlayerAction | 'assist1' | 'assist2' | TagTouchAction;
export const tagKeys = [['KeyQ', 'KeyE'], ['BracketLeft', 'BracketRight']] as const;
export function tagKeyboardBindings(p1: KeyBindings, p2: KeyBindings) {
  const map = new Map<string, { seat: number; action: TagAction }[]>();
  const add = (code: string, seat: number, action: TagAction) => {
    if (code === 'Escape') return;
    const previous = map.get(code) ?? [];
    if (!previous.some(binding => binding.seat === seat)) {
      previous.push({ seat, action });
      map.set(code, previous);
    }
  };
  [p1, p2].forEach((layout, seat) => {
    Object.entries(layout).forEach(([action, codes]) => codes.forEach(code => add(code, seat, action as PlayerAction)));
    tagKeys[seat].forEach((code, i) => add(code, seat, i === 0 ? 'assist1' : 'assist2'));
  });
  return map;
}

const reserved = new Set([4, 5, 9]);
const fallback = { medium: 3, special: 6, dash: 10 } as const;

export function tagPadBindings(bindings: GamepadBindings) {
  const mapped = Object.fromEntries(Object.entries(bindings).map(([action, buttons]) =>
    [action, action === 'reload' ? [] : buttons.filter(button => !reserved.has(button))])) as GamepadBindings;
  for (const action of ['medium', 'special', 'dash'] as const) {
    if (mapped[action].length) continue;
    const button = fallback[action];
    const owners = Object.keys(mapped).filter(key => mapped[key as PlayerAction].includes(button)) as PlayerAction[];
    // The default Y and LT duplicate jump and ultimate; keep those actions on
    // their other buttons. Never take a user's only button for another action.
    if (owners.some(owner => !['jump', 'ult'].includes(owner) || mapped[owner].length === 1)) continue;
    for (const owner of owners) mapped[owner] = mapped[owner].filter(value => value !== button);
    mapped[action] = [button];
  }
  return mapped;
}

type Pad = Pick<Gamepad, 'index' | 'mapping' | 'connected' | 'axes' | 'buttons'>;
type Seat = { index?: number; start: boolean; neutral: boolean; held: [number | undefined, number | undefined]; fired: [boolean, boolean] };
const newSeat = (index?: number): Seat => ({ index, start: false, neutral: false, held: [undefined, undefined], fired: [false, false] });

export function createTagGamepads() {
  let seats = [newSeat(), newSeat()];
  const resetActions = (seat: Seat) => { seat.neutral = false; seat.held.fill(undefined); seat.fired.fill(false); };
  return {
    suspend() {
      for (const seat of seats) {
        resetActions(seat);
        seat.start = true;
      }
    },
    poll(pads: ArrayLike<Pad | null>, playerCount: number, playing: boolean, now: number, bindings: GamepadBindings, deadzone: number,
      actions: [PlayerAction[], PlayerAction[]], emit: (seat: number, action: TagTouchAction) => void) {
      const connected = Array.from(pads).filter((pad): pad is Pad => Boolean(pad?.connected && pad.mapping === 'standard'));
      seats = seats.map(seat => connected.some(pad => pad.index === seat.index) ? seat : newSeat());
      for (const pad of connected) {
        if (seats.some(seat => seat.index === pad.index)) continue;
        const free = seats.findIndex((seat, index) => index < playerCount && seat.index === undefined);
        if (free >= 0) seats[free] = newSeat(pad.index);
      }
      let togglePause = false;
      for (let i = 0; i < playerCount; i++) {
        const seat = seats[i];
        const pad = connected.find(candidate => candidate.index === seat.index);
        if (!pad) continue;
        const button = (index: number) => Boolean(pad.buttons[index]?.pressed);
        const start = button(9);
        if (start && !seat.start) togglePause = true;
        seat.start = start;
        const [x = 0, y = 0] = pad.axes;
        const moving = Math.abs(x) > deadzone || Math.abs(y) > deadzone;
        if (!playing || togglePause) { resetActions(seat); continue; }
        if (!seat.neutral) {
          seat.neutral = !moving && !pad.buttons.some(value => value.pressed);
          continue;
        }
        for (const action of Object.keys(bindings) as PlayerAction[]) {
          if (bindings[action].some(button) ||
              (action === 'left' && x < -deadzone) || (action === 'right' && x > deadzone) ||
              (action === 'down' && y > deadzone) || (action === 'jump' && y < -0.7)) actions[i].push(action);
        }
        TAG_TOUCH_ACTIONS.forEach(({ assist, swap }, slot) => {
          const began = seat.held[slot];
          const pressed = button(4 + slot);
          if (pressed && began === undefined) {
            seat.held[slot] = now;
            seat.fired[slot] = false;
          } else if (began !== undefined) {
            if (!seat.fired[slot] && now - began >= TAG_TOUCH_HOLD_MS) {
              emit(i, swap);
              seat.fired[slot] = true;
            } else if (!pressed && !seat.fired[slot]) emit(i, assist);
            if (!pressed) seat.held[slot] = undefined;
          }
        });
      }
      return togglePause;
    },
  };
}
