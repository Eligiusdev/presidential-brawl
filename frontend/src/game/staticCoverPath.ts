// These routes render their own opaque cover, not the shared combat canvas.
export function isStaticCoverPath(pathname: string) {
  const route = pathname.replace(/\/+$/, '');
  return route === '' || route === '/combat' || /^\/room\/[A-Za-z0-9]+$/.test(route);
}
