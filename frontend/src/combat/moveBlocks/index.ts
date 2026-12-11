import b01 from './block01.json';
import b02 from './block02.json';
import b03 from './block03.json';
import b04 from './block04.json';
import b05 from './block05.json';
import b06 from './block06.json';
import b07 from './block07.json';
import b08 from './block08.json';
import b09 from './block09.json';
import b10 from './block10.json';
import b11 from './block11.json';
import b12 from './block12.json';

export interface RegularMove {
  name: string;
  score: string;
  reach?: number;
  advance?: number;
  height?: number;
  launch?: readonly number[];
  // [ascenso, velocidad horizontal]; solo empuje lateral desde la pared.
  wallLaunch?: readonly number[];
  // Preparación, ventana activa, recuperación, daño total nominal.
  frames?: readonly number[];
}
export const REGULAR_MOVE_BOOK_VERSION = 1;
export const MOVE_BLOCKS: readonly Record<string, readonly RegularMove[]>[] =
  [b01, b02, b03, b04, b05, b06, b07, b08, b09, b10, b11, b12];
export const regularMoveBooks: Readonly<Record<string, readonly RegularMove[]>> =
  Object.assign({}, ...MOVE_BLOCKS);
