import { TAG_HUD_MEMBER_STRIDE, TAG_HUD_STRIDE, TagHUDField, TagHUDMemberField } from './wasmBridge';

export type TagReserve = { id: string; cooldown: number; ko: boolean };

export function readTagReserves(team: readonly string[], state: Uint32Array | null, seat = 0): TagReserve[] {
  const base = seat * TAG_HUD_STRIDE;
  const active = state?.[base + TagHUDField.ActiveMember] ?? 0;
  return team.flatMap((id, slot) => {
    if (slot === active) return [];
    const offset = base + TagHUDField.FirstMember + slot * TAG_HUD_MEMBER_STRIDE;
    return [{ id, cooldown: Math.ceil((state?.[offset + TagHUDMemberField.AssistCooldown] ?? 0) / 60),
      ko: state !== null && state[offset + TagHUDMemberField.Health] === 0 }];
  });
}
