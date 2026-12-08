// Close a screen: back when there is a history entry, otherwise (e.g. after a restored return) the course tab.
type CloseRouter = { back: () => void; replace: (href: any) => void; canGoBack?: () => boolean };

export function closeOrCourse(router: CloseRouter): void {
  if (typeof router.canGoBack === 'function' && !router.canGoBack()) router.replace('/(tabs)/course');
  else router.back();
}
