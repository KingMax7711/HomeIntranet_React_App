import { BellRing, Check, Copy, Download, Milk, Undo2 } from "lucide-react";
import { useRef, useState } from "react";
import { shoppingSample } from "~/releases/discovery";
import styles from "./DiscoveryTour.module.css";

export function FridgeDemo() {
    const [stock, setStock] = useState(6);
    return (
        <div className={styles.demo}>
            <div className={styles.row}>
                <span className={styles.icon} data-tone="fridge"><Milk size={20} /></span>
                <div className={styles.grow}><b>Yaourts nature</b><p>Frigo démo · Dans 2 jours</p></div>
                <b role="status" aria-atomic="true">× {stock}</b>
            </div>
            <div className={styles.stock}><div style={{ width: stock / 6 * 100 + "%" }} /></div>
            <div className={styles.actions}>
                <button className={styles.light} disabled={!stock} onClick={() => setStock(stock - 1)}>
                    {stock ? <><Check size={16} />Consommer un yaourt</> : "Stock épuisé"}
                </button>
                {stock < 6
                    ? <button className={styles.quiet} onClick={() => setStock(stock + 1)}><Undo2 size={16} />Annuler</button>
                    : <small>6 sur 6</small>}
            </div>
        </div>
    );
}

export function PushDemo() {
    const [enabled, setEnabled] = useState(false);
    return (
        <div className={styles.demo}>
            <div className={styles.row}>
                <span className={styles.icon} data-tone="phone"><BellRing size={20} /></span>
                <div className={styles.grow}><b>Point frigo de 8 h</b><p>Aperçu sur cet appareil</p></div>
                <button role="switch" aria-label="Simuler le point frigo" aria-checked={enabled}
                    className={styles.toggle} onClick={() => setEnabled(!enabled)} />
            </div>
            <div className={styles.sample} role="status">
                {enabled ? <><b>Le point sur ton frigo</b><p>Le lait et le beurre sont à consommer dans les deux prochains jours.</p></>
                    : <p>Active le bouton pour simuler un rappel, sans envoyer de notification.</p>}
            </div>
        </div>
    );
}

function SampleList({ remaining }: { remaining: boolean }) {
    const text = shoppingSample(remaining);
    const sample = useRef<HTMLDivElement>(null);
    const [message, setMessage] = useState("");

    async function copy() {
        try {
            await navigator.clipboard.writeText(text);
            setMessage("Liste copiée !");
        } catch {
            if (!sample.current) return;
            window.getSelection()?.selectAllChildren(sample.current);
            setMessage("Utilise la commande Copier de ton appareil.");
        }
    }

    return (
        <>
            <div className={styles.sample} ref={sample} aria-live="polite">{text}</div>
            <div className={styles.actions}>
                <button className={styles.light} onClick={copy}><Copy size={16} />Copier</button>
                <a className={styles.quiet} download="NestBoard-Exemple.txt"
                    href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)}>
                    <Download size={16} />Fichier .txt
                </a>
            </div>
            <small role="status">{message}</small>
        </>
    );
}

export function ShoppingDemo() {
    const [remaining, setRemaining] = useState(true);
    return (
        <div className={styles.demo}>
            <div className={styles.tabs} role="group" aria-label="Articles à exporter">
                <button aria-pressed={!remaining} onClick={() => setRemaining(false)}>Tous · 3</button>
                <button aria-pressed={remaining} onClick={() => setRemaining(true)}>Restants · 2</button>
            </div>
            <SampleList key={String(remaining)} remaining={remaining} />
        </div>
    );
}
