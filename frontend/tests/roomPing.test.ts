import { describe, expect, it, vi } from 'vitest';
import { RoomPing } from '../src/network/roomPing';

describe('RoomPing (protocolo sin ID en pong)', () => {
  it('mide el viaje real y caduca una lectura vieja', () => {
    const ping = new RoomPing();
    expect(ping.current(0)).toBeNull();
    expect(ping.pong(20)).toBeNull();
    ping.probe(100, () => true);
    expect(ping.pong(171.6)).toBeCloseTo(71.6);
    expect(ping.current(180)).toBe(72);
    expect(ping.current(7200)).toBeNull();
  });

  it('no atribuye una respuesta tardía u oculta a otro envío', () => {
    const ping = new RoomPing();
    const send = vi.fn(() => true);
    ping.probe(10, send);
    ping.probe(5200, send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(ping.pong(5210)).toBeNull();
    ping.probe(5250, send);
    ping.suspend();
    expect(ping.pong(5280)).toBeNull();
    expect(ping.current(5280)).toBeNull();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('no abre un vuelo si no salió el mensaje y respeta la cadencia', () => {
    const ping = new RoomPing();
    ping.probe(100, () => false);
    expect(ping.pong(130)).toBeNull();
    const send = vi.fn(() => true);
    ping.probe(200, send);
    expect(ping.pong(250)).toBe(50);
    ping.probe(2699, send);
    ping.probe(2700, send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(ping.pong(2763)).toBe(63);
  });
});
