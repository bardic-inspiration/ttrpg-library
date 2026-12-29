import { useLayoutEffect, useState } from 'preact/hooks';

type FocusTarget = () => HTMLElement | null | undefined;

/** Resolve a replacement control, row or heading once the action's DOM changes have landed. */
export function useFocusAfterRender() {
  const [request, setRequest] = useState<{ resolve: FocusTarget }>();
  useLayoutEffect(() => {
    if (!request) return;
    const target = request.resolve();
    if (target?.isConnected) {
      if (target.tabIndex < 0) target.tabIndex = -1;
      target.focus();
    }
    setRequest(undefined);
  }, [request]);
  return (resolve: FocusTarget) => setRequest({ resolve });
}
