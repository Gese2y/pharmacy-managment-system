import { useRef, useEffect, useState } from "react";

export function Capsule({
  mode,
  paused,
  brand,
  ink,
}: {
  mode: number;
  paused: boolean;
  brand: string;
  ink?: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const view = useRef({ mode, paused });
  useEffect(() => {
    view.current = { mode, paused };
  }, [mode, paused]);
  useEffect(() => {
    const node = element.current!;
    setReady(false);
    let alive = true,
      dispose: (() => void) | undefined;
    import("./scene")
      .then(({ mount }) => {
        if (!alive) return;
        try {
          dispose = mount(node, view, () => setReady(true), brand, ink);
        } catch {
          setReady(false);
        }
      })
      .catch(() => setReady(false));
    return () => {
      alive = false;
      dispose?.();
    };
  }, [brand, ink]);
  return (
    <div
      className={"stage" + (ready ? " active" : "")}
      ref={element}
      aria-hidden="true"
    >
      {brand === "Gelead" ? (
        <img className="backup" src="/images/capsule.webp" alt="" />
      ) : (
        <div className="backup spareCapsule">
          <span>{brand} +</span>
        </div>
      )}
    </div>
  );
}
