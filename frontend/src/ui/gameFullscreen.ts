type FullscreenDocument = Pick<Document, 'documentElement' | 'fullscreenElement'>;
type GameOrientation = { type: string; lock?: (orientation: 'landscape') => Promise<void> };

export async function enterGameFullscreen(
  doc: FullscreenDocument = document,
  orientation: GameOrientation | undefined = screen.orientation,
): Promise<{ fullscreen: boolean; landscape: boolean }> {
  let fullscreen = Boolean(doc.fullscreenElement);
  if (!fullscreen && doc.documentElement.requestFullscreen) {
    try {
      await doc.documentElement.requestFullscreen({ navigationUI: 'hide' });
      fullscreen = true;
    } catch {
      // Still try orientation for installed apps that can lock on their own.
    }
  }

  if (orientation?.type.startsWith('landscape')) return { fullscreen, landscape: true };
  try {
    if (orientation?.lock) {
      await orientation.lock('landscape');
      return { fullscreen, landscape: true };
    }
  } catch {
    // Rotation can still be done manually without leaving fullscreen.
  }
  return { fullscreen, landscape: false };
}
