import { useState, useRef, useEffect } from "react";
import { templatePath, type StudioPreview } from "../site-content";

export function Preview({
  data,
  design,
  phone,
}: {
  data: StudioPreview;
  design: number;
  phone: boolean;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [width, measure] = useState(0);
  const w = phone ? 390 : 1366,
    h = phone ? 844 : 855;
  const scale = width / w;
  useEffect(() => {
    const box = host.current!;
    const observer = new ResizeObserver(() => measure(box.clientWidth));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const send = () =>
      frame.current?.contentWindow?.postMessage(data, location.origin);
    const ready = (e: MessageEvent) => {
      if (
        e.source === frame.current?.contentWindow &&
        e.origin === location.origin &&
        e.data === "gelead-ready"
      )
        send();
    };
    window.addEventListener("message", ready);
    send();
    return () => window.removeEventListener("message", ready);
  }, [data]);
  return (
    <div
      className={"siteMock" + (phone ? " phone" : "")}
      ref={host}
      style={{ aspectRatio: w + "/" + h }}
    >
      <iframe
        key={design}
        title="Website preview"
        ref={frame}
        src={templatePath(design) + "?studio=1"}
        onLoad={() =>
          frame.current?.contentWindow?.postMessage(data, location.origin)
        }
        style={{ width: w, height: h, transform: "scale(" + scale + ")" }}
      />
    </div>
  );
}
