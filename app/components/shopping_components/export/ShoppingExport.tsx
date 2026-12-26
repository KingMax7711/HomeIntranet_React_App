import { Copy, Download, Eye, FileDown, Share2, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { ErrorNotice } from "~/components/ErrorNotice";
import PdfPreview from "../../pdf/PdfPreview";
import PrintPdf from "../../pdf/PrintPdf";
import ExportSettings from "./ExportSettings";
import { countLabel, defaults, prepareShopping, shoppingText, type Source } from "./prepareShopping";
import { useExportFile, useLists } from "./useShoppingExport";

export default function ShoppingExport({ list }: { list: Source }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" className="btn btn-soft btn-primary btn-sm min-h-10" aria-haspopup="dialog"
                onClick={() => { setOpen(true); dialog.current?.showModal(); }}>
                <FileDown size={16} />Exporter
            </button>
            <dialog ref={dialog} aria-label="Exporter ma liste de courses" className="modal backdrop:bg-neutral/45"
                onClose={() => setOpen(false)}>
                {open && <Workspace initial={list} close={() => dialog.current?.close()} />}
            </dialog>
        </>
    );
}

function Workspace({ initial, close }: { initial: Source; close: () => void }) {
    const data = useLists(initial);
    const { source, detailError, retryList, offline } = data;
    const [options, setOptions] = useState(defaults);
    const [preview, setPreview] = useState(false);
    const [pdf, setPdf] = useState(true);
    const report = useMemo(() => source && prepareShopping(source, options), [source, options]);
    const text = useMemo(() => report ? shoppingText(report) : "", [report]);
    const { file, failed, retry } = useExportFile(report, text, pdf);
    const [feedback, setFeedback] = useState<{ text: string; message: string }>();
    const [sharing, setSharing] = useState(false);
    const manual = useRef<HTMLTextAreaElement>(null);
    const filename = "NestBoard_Courses_" + data.selected + (pdf ? ".pdf" : ".txt");
    const ready = !!report?.count;
    const empty = !!report && !ready;
    const noPending = source?.status === "in_progress" && options.remaining && !!source.items?.length;
    const emptyMessage = noPending ? "Il ne reste aucun article à acheter." : "Cette liste est vide.";

    function reset() {
        setOptions(defaults);
        setPdf(true);
        setFeedback(undefined);
    }

    async function copy() {
        try {
            await navigator.clipboard.writeText(text);
            setFeedback({ text, message: "Liste copiée dans le presse-papiers." });
        } catch {
            setPdf(false);
            setPreview(true);
            setFeedback({ text, message: "Sélectionne le texte puis choisis Copier sur ton appareil." });
            requestAnimationFrame(() => manual.current?.select());
        }
    }

    async function share() {
        if (sharing || (pdf && !file)) return;
        setSharing(true);
        try {
            const payload: ShareData = pdf && file
                ? { files: [new File([file.blob], filename, { type: "application/pdf" })] }
                : { text };
            if (!navigator.share || (navigator.canShare && !navigator.canShare(payload))) {
                setFeedback({ text, message: pdf ? "Partage indisponible. Télécharge le PDF ou passe en mode Texte pour copier la liste."
                    : "Partage indisponible. Copie la liste pour l’envoyer." });
                return;
            }
            await navigator.share(payload);
            setFeedback(undefined);
        } catch (e) {
            if (!(e instanceof Error && e.name === "AbortError")) {
                setFeedback({ text, message: "Partage impossible. Tu peux enregistrer la liste ou la copier en mode Texte." });
            }
        } finally {
            setSharing(false);
        }
    }

    const busy = pdf && ready && !failed && !file;
    const actions = (
        <div className="flex items-center justify-end gap-2 flex-wrap max-sm:[&_.btn]:text-[13px]">
            {pdf && file && <PrintPdf key={file.url} url={file.url} />}
            <button className="btn min-h-11 bg-base-100 px-3" aria-label="Partager" title="Partager"
                disabled={!ready || sharing || (pdf && !file)} onClick={share}>
                <Share2 size={17} /><span className="hidden sm:inline">Partager</span>
            </button>
            {pdf ? file ? (
                <a className="btn btn-primary min-h-11 max-sm:flex-1 px-2 sm:px-4" href={file.url} download={filename}>
                    <Download size={17} />Télécharger le PDF
                </a>
            ) : <button className="btn btn-primary min-h-11 max-sm:flex-1" disabled>
                {busy ? "Préparation du PDF…" : "Télécharger le PDF"}
            </button> : (
                <button className="btn btn-primary min-h-11 max-sm:flex-1" disabled={!ready} onClick={copy}>
                    <Copy size={17} />Copier la liste
                </button>
            )}
        </div>
    );

    return (
        <div className="modal-box flex flex-col gap-3 lg:gap-5 w-full max-w-[76rem] max-h-dvh h-dvh lg:h-[94dvh] lg:max-h-[62rem] bg-base-200 max-lg:rounded-none p-3 sm:p-5 lg:p-6 overflow-hidden text-base-content text-left">
            <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Exporter ma liste de courses</h2>
                    <p className="hidden sm:block text-sm opacity-70 mt-1">Prépare ta liste pour le magasin ou partage-la avec tes proches.</p>
                </div>
                <div className="hidden lg:block">{actions}</div>
                <button className="btn btn-ghost btn-circle size-11 p-0 shrink-0" autoFocus aria-label="Fermer" onClick={close}><X size={20} /></button>
            </div>
            <div className="lg:hidden grid grid-cols-2 rounded-xl bg-base-300 p-1">
                {[false, true].map(tab => (
                    <button className="btn btn-ghost h-11 aria-pressed:bg-base-100 aria-pressed:text-primary aria-pressed:shadow-sm"
                        key={String(tab)} aria-pressed={tab === preview} onClick={() => setPreview(tab)}>
                        {tab ? <><Eye size={16} />Aperçu</> : <><SlidersHorizontal size={16} />Réglages</>}
                    </button>
                ))}
            </div>
            {offline && <p role="status" className="text-sm text-center bg-warning/15 p-2 rounded-xl">
                Synchronisation interrompue. L’export utilise la dernière liste reçue.
            </p>}
            {detailError && <ErrorNotice message={detailError} onRetry={retryList} />}
            {failed && <ErrorNotice message="PDF indisponible. Tu peux aussi exporter en texte." onRetry={retry} />}
            {feedback?.text === text && <p role="status" className="text-sm text-center text-primary">{feedback.message}</p>}
            <div className="grid flex-1 min-h-0 grid-rows-1 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-5">
                <div className={(preview ? "hidden " : "") + "lg:block min-w-0 overflow-y-auto overscroll-contain lg:pr-1"}>
                    <ExportSettings data={data} options={options} setOptions={setOptions} pdf={pdf}
                        setPdf={value => { setPdf(value); setFeedback(undefined); }} reset={reset} />
                </div>
                <div className={(preview ? "" : "hidden ") + "lg:block min-w-0 min-h-0"}>
                    {pdf && file ? <PdfPreview title="Liste de courses" key={file.url} blob={file.blob} />
                        : !pdf && report && ready ? (
                            <div className="flex flex-col h-full bg-base-100 border border-base-content/10 rounded-2xl overflow-hidden shadow-sm text-sm">
                                <div className="flex items-center justify-between p-2 pl-4">
                                    <strong>Aperçu · Texte</strong>
                                    <button className="btn btn-sm btn-ghost text-primary" onClick={() => manual.current?.select()}>Tout sélectionner</button>
                                </div>
                                <div className="min-h-0 flex-1 bg-base-300 p-3 sm:p-5">
                                    <textarea readOnly ref={manual} aria-label="Texte à partager" value={text}
                                        className="block h-full w-full max-w-xl mx-auto p-4 sm:p-7 rounded-lg bg-base-100 shadow-md resize-none leading-relaxed text-base sm:text-sm" />
                                </div>
                                <div className="flex items-center justify-between gap-2 p-3">
                                    {countLabel(report.count)} · {text.length} caractères
                                    {file && <a className="btn btn-ghost btn-sm text-primary" download={filename} href={file.url}>
                                        <Download size={16} />Fichier .txt
                                    </a>}
                                </div>
                            </div>
                        ) : (
                            <div className="h-full grid place-content-center justify-items-center text-center gap-3 rounded-2xl bg-base-100 p-4">
                                {busy && <span className="loading loading-spinner text-primary" />}
                                <p role="status">{detailError ? "Liste indisponible." : !report ? "Chargement de la liste…"
                                    : empty ? emptyMessage : failed ? "Aperçu indisponible." : "Préparation du PDF…"}</p>
                                {empty && noPending && <button className="btn btn-soft btn-primary"
                                    onClick={() => setOptions({ ...options, remaining: false })}>Afficher tous les articles</button>}
                            </div>
                        )}
                </div>
            </div>
            <div className="lg:hidden pb-[env(safe-area-inset-bottom)]">
                {empty && !preview && <p role="status" className="mb-2 text-sm text-center">{emptyMessage}</p>}
                {actions}
            </div>
        </div>
    );
}
