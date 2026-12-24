import { ExternalLink, Printer } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export default function PrintInventory({ url }: { url: string }) {
    const [status, setStatus] = useState<"idle" | "loading" | "requested" | "reader">("idle");
    const frame = useRef<HTMLIFrameElement>(null);

    useEffect(() => {
        if (status !== "loading") return;
        const timer = window.setTimeout(() => setStatus("reader"), 10000);
        return () => window.clearTimeout(timer);
    }, [status]);

    function print() {
        try {
            const target = frame.current?.contentWindow;
            if (!target) throw new Error();
            target.print();
            setStatus("requested");
        } catch {
            setStatus("reader");
        }
    }

    function start() {
        // Mobile PDF viewers can print just the first page of an embedded PDF.
        const mobile = /iPhone|iPad|iPod|Android/.test(navigator.userAgent)
            || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
        if (mobile || navigator.pdfViewerEnabled === false) {
            setStatus("reader");
            window.open(url, "_blank", "noopener,noreferrer");
        } else if (status === "requested") {
            print();
        } else {
            setStatus("loading");
        }
    }

    return (
        <>
            {(status === "loading" || status === "requested") && (
                <iframe ref={frame} title="Document à imprimer" aria-hidden="true" tabIndex={-1}
                    src={url} className="fixed top-0 left-0 size-px pointer-events-none opacity-0"
                    onLoad={() => { if (status === "loading") print(); }}
                    onError={() => setStatus("reader")} />
            )}
            <button type="button" className="btn btn-soft btn-primary min-h-11 px-3 lg:ml-auto"
                disabled={status === "loading"} onClick={start} title="Imprimer le PDF" aria-label="Imprimer le PDF">
                <Printer size={17} />
                <span className="hidden sm:inline">{status === "loading" ? "Ouverture…" : "Imprimer"}</span>
            </button>
            {(status === "reader" || status === "requested") && (
                <div role="status" className="order-last w-full text-center text-xs">
                    {status === "reader" ? "Dans le lecteur PDF, choisis Imprimer via le menu ou Partager. " : "Impression indisponible ? "}
                    <a href={url} target="_blank" rel="noopener noreferrer" className="link text-primary">
                        Ouvrir le PDF <ExternalLink size={12} className="inline" />
                    </a>
                </div>
            )}
        </>
    );
}
