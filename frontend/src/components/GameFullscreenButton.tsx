import { Maximize, Minimize } from 'lucide-react';
import { useEffect, useState } from 'react';
import { enterGameFullscreen } from '../ui/gameFullscreen';

export function GameFullscreenButton() {
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const update = () => setActive(Boolean(document.fullscreenElement));
    update();
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  // An installed fullscreen app is already immersive without a fullscreen element.
  if (!document.fullscreenEnabled || window.matchMedia('(display-mode: fullscreen)').matches && !active) return null;
  const Icon = active ? Minimize : Maximize;

  const toggle = async () => {
    setFailed(false);
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (!(await enterGameFullscreen()).fullscreen) setFailed(true);
    } catch {
      setFailed(true);
    }
  };

  return <div className="game-fullscreen-control">
    <button type="button" className="game-fullscreen-button" onClick={() => void toggle()}>
      <Icon size={16} aria-hidden="true" />
      {active ? 'Salir de pantalla completa' : 'Pantalla completa'}
    </button>
    {failed && <p role="status">No se pudo cambiar la pantalla completa en este navegador.</p>}
  </div>;
}
