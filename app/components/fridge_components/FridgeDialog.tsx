import { X } from "lucide-react";
import { useId, type ReactNode, type RefObject } from "react";

type Props = {
    wide?: boolean;
    title: string;
    dialog: RefObject<HTMLDialogElement | null>;
    children: ReactNode;
    onClose?: () => void;
};

export default function FridgeDialog({ title, dialog, children, onClose, wide }: Props) {
    const heading = useId();
    const pending = () => dialog.current?.querySelector('[aria-busy="true"]');
    return (
        <dialog
            ref={dialog}
            className="modal backdrop:bg-neutral/45"
            aria-labelledby={heading}
            onClose={onClose}
            onCancel={(event) => {
                if (pending()) event.preventDefault();
            }}
        >
            <div className={`modal-box w-[94%] ${wide ? "max-w-[76rem] max-lg:max-w-[38rem]" : "max-w-[35rem]"} max-h-[88dvh] overflow-y-auto overscroll-contain rounded-[18px] bg-base-200 p-0 shadow-2xl scroll-pt-20 scroll-pb-20`}>
                <header className="sticky top-0 z-40 flex items-center justify-between gap-3 bg-base-200 px-4 sm:px-5 py-3 border-b border-base-content/10">
                    <h2
                        id={heading}
                        className="min-w-0 text-xl font-bold tracking-tight line-clamp-2 [overflow-wrap:anywhere]"
                    >
                        {title}
                    </h2>
                    <button
                        type="button"
                        className="btn btn-ghost btn-circle min-h-11 min-w-11 shrink-0"
                        aria-label="Fermer"
                        onClick={() => {
                            if (!pending()) dialog.current?.close();
                        }}
                    >
                        <X size={20} />
                    </button>
                </header>
                <div className="p-3 sm:p-5 [overflow-wrap:anywhere] [&_.form-control]:min-w-0 [&_.form-control]:flex [&_.form-control]:flex-col [&_.form-control]:gap-1 [&_.label-text]:text-sm [&_.label-text]:font-medium [&_.input]:min-w-0 [&_.select]:min-w-0 [&_.textarea]:w-full">
                    {children}
                </div>
            </div>
        </dialog>
    );
}
