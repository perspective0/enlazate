import { useEffect, useRef } from "react";

export type StaffEvent = {
  id?: number;
  type?: string;
  admin_id?: number;
  admin_name?: string;
  payload?: Record<string, unknown>;
};

// Escucha el canal en vivo del panel de staff. Ignora los eventos hechos por
// el mismo usuario y vuelve a conectar solo si el navegador lo hace.
export function useStaffEvents(
  api: string,
  pageId: number | null,
  currentAdminId: number | null | undefined,
  onEvent: (event: StaffEvent) => void,
) {
  const handler = useRef(onEvent);
  handler.current = onEvent;
  useEffect(() => {
    if (!pageId || !("EventSource" in window)) return;
    const source = new EventSource(
      `${api}/api/staff/events?page_id=${pageId}`,
      { withCredentials: true },
    );
    const listener = (event: Event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as StaffEvent;
        if (!data || typeof data !== "object") return;
        if (currentAdminId != null && data.admin_id === currentAdminId) return;
        handler.current(data);
      } catch {
        /* ignora eventos mal formados */
      }
    };
    source.addEventListener("staff-event", listener);
    return () => {
      source.removeEventListener("staff-event", listener);
      source.close();
    };
  }, [api, pageId, currentAdminId]);
}
