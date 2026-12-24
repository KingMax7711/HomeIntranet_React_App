import { ChevronLeft, ChevronRight, Maximize, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

const control = "btn btn-ghost btn-sm min-h-11 min-w-10 px-2";

export default function InventoryPreview({ blob }: { blob: Blob }) {
    const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
    const [page, setPage] = useState(1);
    const [zoom, setZoom] = useState<number | "width" | "page">("width");
    const [size, setSize] = useState({ width: 0, height: 0 });
    const [failed, setFailed] = useState(false);
    const [retry, setRetry] = useState(0);
    const stage = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        let cancelled = false;
        let task: ReturnType<typeof import("pdfjs-dist").getDocument> | undefined;
        async function load() {
            const [pdfjs, worker, data] = await Promise.all([
                import("pdfjs-dist"),
                import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
                blob.arrayBuffer(),
            ]);
            if (cancelled) return;
            pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
            task = pdfjs.getDocument({ data });
            const pdf = await task.promise;
            if (!cancelled) setDocument(pdf);
        }
        load().catch(() => { if (!cancelled) setFailed(true); });
        return () => {
            cancelled = true;
            void task?.destroy();
        };
    }, [blob, retry]);

    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect;
            setSize({ width, height });
        });
        observer.observe(stage.current!);
        return () => observer.disconnect();
    }, []);

    // A4 dimensions in CSS pixels at 96 dpi.
    const scale = typeof zoom === "number" ? zoom : Math.min(size.width / 794,
        zoom === "page" ? size.height / 1123 : 1);
    useEffect(() => {
        if (!document || !scale || failed) return;
        const el = canvas.current!;
        const box = stage.current!;
        let cancelled = false;
        let render: RenderTask | undefined;
        el.style.visibility = "hidden";
        async function paint(pdf: PDFDocumentProxy) {
            const sheet = await pdf.getPage(page);
            if (cancelled) return;
            const ratio = Math.min(window.devicePixelRatio || 1, 2, 2.5 / scale);
            const viewport = sheet.getViewport({ scale: scale * ratio * 96 / 72 });
            el.width = Math.ceil(viewport.width);
            el.height = Math.ceil(viewport.height);
            el.style.width = Math.floor(viewport.width / ratio) + "px";
            el.style.height = Math.floor(viewport.height / ratio) + "px";
            render = sheet.render({ canvas: el, viewport });
            await render.promise;
            if (!cancelled) {
                box.scrollTo(0, 0);
                el.style.visibility = "visible";
            }
        }
        paint(document).catch(() => { if (!cancelled) setFailed(true); });
        return () => {
            cancelled = true;
            render?.cancel();
        };
    }, [document, page, scale, failed]);

    return (
        <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-base-100 shadow-sm border border-base-content/10">
            <div className="flex flex-wrap items-center justify-center gap-x-3 px-1 py-1 text-sm sm:justify-between sm:px-3">
                <strong className="hidden xl:block">Aperçu A4</strong>
                <div className="flex items-center">
                    <button className={control} type="button" aria-label="Page précédente"
                        disabled={!document || page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></button>
                    <span aria-live="polite" className="tabular-nums">Page {page} / {document?.numPages ?? "…"}</span>
                    <button className={control} type="button" aria-label="Page suivante"
                        disabled={!document || page >= document.numPages} onClick={() => setPage(page + 1)}><ChevronRight size={18} /></button>
                </div>
                <div className="flex items-center">
                    <button className={control} type="button" aria-label="Réduire" disabled={scale <= 0.25}
                        onClick={() => setZoom(Math.max(0.25, scale - 0.15))}><Minus size={16} /></button>
                    <button className={control} type="button" aria-label="Ajuster à la largeur" title="Ajuster à la largeur"
                        onClick={() => setZoom("width")}>{Math.round(scale * 100)} %</button>
                    <button className={control} type="button" aria-label="Agrandir" disabled={scale >= 2}
                        onClick={() => setZoom(Math.min(2, scale + 0.15))}><Plus size={16} /></button>
                    <button className={control} type="button" aria-label="Page entière" title="Page entière"
                        onClick={() => setZoom("page")}><Maximize size={16} /></button>
                </div>
            </div>
            <div ref={stage} className="min-h-0 flex-1 overflow-auto overscroll-contain bg-[#e8ebf2] p-2 sm:p-4 [scrollbar-gutter:stable]">
                {failed ? (
                    <div className="rounded-xl bg-base-100 p-4" role="alert">
                        Aperçu indisponible. Le PDF reste téléchargeable.
                        <button className="btn btn-sm min-h-11" type="button" onClick={() => {
                            setDocument(null);
                            setFailed(false);
                            setRetry(n => n + 1);
                        }}>Réessayer</button>
                    </div>
                ) : !document && <p className="text-center text-slate-700" role="status">Ouverture du PDF…</p>}
                <canvas ref={canvas} hidden={!document || failed} role="img" aria-label={`Inventaire, page ${page}`}
                    className="mx-auto max-w-none shadow-lg" />
            </div>
        </div>
    );
}
