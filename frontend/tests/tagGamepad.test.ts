import { describe, expect, it } from 'vitest';
import { DEFAULT_GAMEPAD_BINDINGS, DEFAULT_P1_KEYS, DEFAULT_P2_KEYS } from '../src/config/defaultConfig';
import { createTagGamepads, tagKeyboardBindings, tagPadBindings } from '../src/input/tagGamepad';
import { readTagReserves } from '../src/render/tagReserves';
import { TAG_HUD_STRIDE, TAG_HUD_MEMBER_STRIDE, TagHUDField, TagHUDMemberField } from '../src/render/wasmBridge';
import type { PlayerAction } from '../src/types/game';

describe('Tag controls', () => {
  it('honors remapped keys instead of consuming them as assist shortcuts', () => {
    const bindings = tagKeyboardBindings({ ...DEFAULT_P1_KEYS, light: ['KeyQ'] }, DEFAULT_P2_KEYS);
    expect(bindings.get('KeyQ')).toEqual([{ seat: 0, action: 'light' }]);
    expect(bindings.get('KeyJ')).toBeUndefined();
    expect(bindings.get('KeyE')).toEqual([{ seat: 0, action: 'assist2' }]);
  });
  it('keeps all default gamepad combat actions after reserving the bumpers', () => {
    const layout = tagPadBindings(DEFAULT_GAMEPAD_BINDINGS);
    expect(layout).toMatchObject({ medium: [3], special: [6], dash: [10], ult: [7], reload: [] });
    expect(Object.values(layout).flat()).not.toContain(4);
    expect(Object.values(layout).flat()).not.toContain(5);
  });
  it('keeps the second player on their seat when the first disconnects', () => {
    const controller = createTagGamepads();
    const pad = (index: number) => ({ index, mapping: 'standard' as const, connected: true, axes: [0, 0],
      buttons: Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 })) });
    const p1 = pad(0), p2 = pad(1);
    const poll = (now: number) => {
      const moves: [PlayerAction[], PlayerAction[]] = [[], []];
      const gestures: Array<[number, string]> = [];
      const start = controller.poll([p1, p2], 2, true, now, tagPadBindings(DEFAULT_GAMEPAD_BINDINGS), .25,
        moves, (seat, action) => gestures.push([seat, action]));
      return { moves, gestures, start };
    };
    poll(0);
    p1.connected = false;
    p2.buttons[2].pressed = true;
    p2.buttons[4].pressed = true;
    expect(poll(50).moves).toEqual([[], ['light']]);
    p2.buttons[4].pressed = false;
    expect(poll(110).gestures).toEqual([[1, 'assistTap1']]);
    p2.buttons[5].pressed = true;
    poll(130);
    expect(poll(429).gestures).toEqual([]);
    expect(poll(430).gestures).toEqual([[1, 'tagSwap2']]);
    p2.buttons[5].pressed = false;
    expect(poll(500).gestures).toEqual([]);
    p2.buttons[9].pressed = true;
    expect(poll(510).start).toBe(true);
    expect(poll(520).start).toBe(false);
  });
  it('changes reserve labels after a swap and decodes cooldown and KO separately', () => {
    const state = new Uint32Array(TAG_HUD_STRIDE * 2);
    state[TagHUDField.ActiveMember] = 1;
    state[TagHUDField.FirstMember + TagHUDMemberField.Health] = 1;
    state[TagHUDField.FirstMember + TagHUDMemberField.AssistCooldown] = 61;
    expect(readTagReserves(['bolivar', 'lincoln', 'aquiles'], state)).toEqual([
      { id: 'bolivar', ko: false, cooldown: 2 }, { id: 'aquiles', ko: true, cooldown: 0 },
    ]);
  });
});
