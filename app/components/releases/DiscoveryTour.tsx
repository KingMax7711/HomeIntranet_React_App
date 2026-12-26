import { ArrowLeft, ArrowRight, BellRing, Check, ChevronRight, Refrigerator, ShoppingBasket, Sparkles, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { swipeDirection, type DiscoveryStep } from "~/releases/discovery";
import { pictures } from "~/releases/pictures";
import { FridgeDemo, PushDemo, ShoppingDemo } from "./DiscoveryDemos";
import page from "../../routes/protected/whats_new.module.css";
import styles from "./DiscoveryTour.module.css";

const icons = { fridge: Refrigerator, phone: BellRing, shopping: ShoppingBasket };
const demos = { stock: FridgeDemo, reminder: PushDemo, export: ShoppingDemo };

type Props = {
    open: boolean;
    title: string;
    badge: string;
    steps: DiscoveryStep[];
    step: number;
    onStep: (id: string | null) => void;
    onPause: () => void;
    onFinish: () => void;
};

export function DiscoveryTour({ open, title, badge, steps, step, onStep, onPause, onFinish }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const touch = useRef<{ x: number; y: number } | null>(null);
    // L'accueil précède les étapes numérotées à partir de 1.
    const setStep = (index: number) => onStep(steps[index - 1]?.id ?? null);
    const current = steps[step - 1]?.discovery;
    const picture = current?.illustration ?? "house";
    const last = step === steps.length;
    const next = () => last ? onFinish() : setStep(step + 1);
    const previous = () => setStep(step - 1);

    useLayoutEffect(() => {
        const node = dialog.current;
        if (!open || !node) return;
        node.showModal();
        return () => node.close();
    }, [open]);

    useLayoutEffect(() => {
        touch.current = null;
        if (!open || !dialog.current) return;
        dialog.current.scrollTop = 0;
        heading.current?.focus({ preventScroll: true });
    }, [open, step]);

    return (
        <dialog ref={dialog} className={styles.dialog} aria-labelledby="discovery-title" aria-describedby="discovery-description"
            onCancel={event => { event.preventDefault(); onPause(); }}
            onClick={event => { if (event.target === event.currentTarget) onPause(); }}
            onKeyDown={event => {
                if (!current || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                event.preventDefault();
                if (event.repeat) return;
                if (event.key === "ArrowRight") next();
                else previous();
            }}>
            <button className={styles.close} aria-label="Fermer et reprendre plus tard" onClick={onPause}><X size={21} /></button>
            <div className={page.visual} data-picture={picture}
                onTouchStart={({ touches }) => {
                    touch.current = current && touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
                }}
                onTouchCancel={() => { touch.current = null; }}
                onTouchEnd={({ changedTouches }) => {
                    const start = touch.current;
                    touch.current = null;
                    if (!start) return;
                    const direction = swipeDirection(changedTouches[0].clientX - start.x, changedTouches[0].clientY - start.y);
                    if (direction === 1) next();
                    if (direction === -1) previous();
                }}>
                <img key={step} src={pictures[picture]} alt="" draggable={false} />
            </div>
            <div className={styles.body}>
                {current ? (
                    <div className={styles.dots} role="group" aria-label="Étapes de la découverte">
                        {steps.map((item, index) => (
                            <button key={item.id} aria-current={step === index + 1 ? "step" : undefined}
                                aria-label={`Étape ${index + 1} sur ${steps.length} · ${item.title}`}
                                onClick={() => setStep(index + 1)} />
                        ))}
                    </div>
                ) : <div className={page.date}><span><Sparkles size={15} />{badge}</span></div>}
                <h2 key={step} id="discovery-title" tabIndex={-1} ref={heading}>
                    {current && <span className="sr-only">Étape {step} sur {steps.length}. </span>}
                    {current?.title ?? title}
                </h2>
                <p id="discovery-description">
                    {current?.description ?? (steps.length === 1 ? "Une nouveauté à découvrir dans NestBoard."
                        : `${steps.length === 3 ? "Trois" : steps.length} nouveautés à découvrir dans NestBoard.`)}
                </p>
                {!current && (
                    <div className={styles.hints}>
                        {steps.map(({ id, title, discovery }, index) => {
                            const Icon = icons[discovery.illustration];
                            return (
                                <button key={id} onClick={() => setStep(index + 1)}>
                                    <span className={styles.icon} data-tone={discovery.illustration}><Icon size={20} /></span>
                                    <span className={styles.grow}>{title}<small>{discovery.title}</small></span>
                                    <ChevronRight size={17} />
                                </button>
                            );
                        })}
                    </div>
                )}
                {/* Les exemples restent montés pendant les allers-retours et la pause. */}
                {steps.map(({ id, discovery }, index) => {
                    if (!discovery.demo) return null;
                    const Demo = demos[discovery.demo];
                    return <div key={id} hidden={step !== index + 1}><Demo /></div>;
                })}
                <div className={styles.navigation}>
                    {current && <button className={styles.light} aria-label="Précédent" onClick={previous}><ArrowLeft size={18} /></button>}
                    <button className={page.primary} onClick={next}>
                        {last ? <>Voir les nouveautés <Check size={18} /></>
                            : <>{current ? "Suivant" : "Faire le tour"} <ArrowRight size={17} /></>}
                    </button>
                </div>
                {!current && <button onClick={onPause} className={styles.quiet}>Plus tard</button>}
            </div>
        </dialog>
    );
}
