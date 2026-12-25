import type { Route } from "./+types/settings";
import { useEffect, useState } from "react";
import axios from "axios";
import { Link, useSearchParams } from "react-router";
import NotificationPreferences from "~/components/notification-preferences";
import { Bell, Download, Eye, EyeOff, MonitorSmartphone, ShieldCheck, UserRound } from "lucide-react";
import { Installation } from "~/components/installation";
import PushDevices from "~/components/push-devices";
import { apiClient } from "~/api/apiClient";
import { useAuthStore } from "../../stores/auth";
import { capitalizeFirstLetter, formatDate } from "~/tools/formater";

export function meta({}: Route.MetaArgs) {
    return [{ title: "NestBoard - Paramètres" }];
}

export default function Settings() {
    const user = useAuthStore((s) => s.user);
    const ensureSession = useAuthStore((s) => s.ensureSession);
    const endSession = useAuthStore((s) => s.endSession);

    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [profileMessage, setProfileMessage] = useState<string | null>(null);
    const [profileError, setProfileError] = useState<string | null>(null);
    const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

    const [sessionMessage, setSessionMessage] = useState<string | null>(null);
    const [sessionError, setSessionError] = useState<string | null>(null);
    const [isEndingSessions, setIsEndingSessions] = useState(false);

    useEffect(() => {
        setFirstName(user?.first_name ?? "");
        setLastName(user?.last_name ?? "");
    }, [user?.id, user?.first_name, user?.last_name]);

    const currentFirstName = (user?.first_name ?? "").trim();
    const currentLastName = (user?.last_name ?? "").trim();
    const trimmedFirstName = firstName.trim();
    const trimmedLastName = lastName.trim();

    const hasProfileChanges =
        !!user &&
        (trimmedFirstName !== currentFirstName || trimmedLastName !== currentLastName);

    const isProfileButtonDisabled =
        isUpdatingProfile ||
        !user ||
        !hasProfileChanges ||
        (!trimmedFirstName && !trimmedLastName) ||
        (trimmedFirstName.length > 0 && trimmedFirstName.length < 2) ||
        (trimmedLastName.length > 0 && trimmedLastName.length < 2);

    const isPasswordButtonDisabled =
        isUpdatingPassword ||
        !currentPassword ||
        currentPassword.length < 6 ||
        !newPassword ||
        newPassword.length < 6 ||
        !confirmPassword ||
        confirmPassword.length < 6 ||
        newPassword !== confirmPassword;

    const handleUpdateProfile = async () => {
        if (isProfileButtonDisabled) return;

        setProfileError(null);
        setProfileMessage(null);
        if (trimmedFirstName.length > 0 && trimmedFirstName.length < 2) {
            setProfileError("Le prénom doit contenir au moins 2 caractères.");
            return;
        }
        if (trimmedLastName.length > 0 && trimmedLastName.length < 2) {
            setProfileError("Le nom doit contenir au moins 2 caractères.");
            return;
        }

        setIsUpdatingProfile(true);

        try {
            const payload: { first_name?: string; last_name?: string } = {};
            if (trimmedFirstName !== currentFirstName) {
                payload.first_name = trimmedFirstName;
            }
            if (trimmedLastName !== currentLastName) {
                payload.last_name = trimmedLastName;
            }

            await apiClient.post("/users/update", payload);
            await ensureSession();
            setProfileMessage("Profil mis à jour avec succès.");
        } catch (e) {
            if (axios.isAxiosError(e)) {
                const detail = e.response?.data;
                setProfileError(
                    `Impossible de mettre à jour le profil: ${String(detail ?? e.message)}`,
                );
            } else {
                setProfileError(`Erreur inattendue: ${String(e)}`);
            }
        } finally {
            setIsUpdatingProfile(false);
        }
    };

    const handleUpdatePassword = async () => {
        if (isPasswordButtonDisabled) return;

        setPasswordError(null);
        setPasswordMessage(null);

        if (newPassword.length < 6) {
            setPasswordError(
                "Le nouveau mot de passe doit contenir au moins 6 caractères.",
            );
            return;
        }

        setIsUpdatingPassword(true);

        try {
            await apiClient.post("/users/update_password", {
                current_password: currentPassword,
                new_password: newPassword,
            });

            setPasswordMessage("Mot de passe mis à jour avec succès.");
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
        } catch (e) {
            if (axios.isAxiosError(e)) {
                if (e.response?.status === 400) {
                    setPasswordError(
                        "Le mot de passe actuel est incorrect. Veuillez réessayer.",
                    );
                } else {
                    const detail = e.response?.data;
                    setPasswordError(
                        `Impossible de mettre à jour le mot de passe: ${String(detail ?? e.message)}`,
                    );
                }
            } else {
                setPasswordError(`Erreur inattendue: ${String(e)}`);
            }
        } finally {
            setIsUpdatingPassword(false);
        }
    };

    const handleEndAllSessions = async () => {
        if (isEndingSessions || !user) return;

        setSessionError(null);
        setSessionMessage(null);

        const confirmed = window.confirm(
            "Cette action va terminer toutes vos sessions actives. Continuer ?",
        );
        if (!confirmed) return;

        setIsEndingSessions(true);
        try {
            await apiClient.post("/users/end_all_sessions");
            setSessionMessage(
                "Toutes les sessions ont été terminées. Vous allez être redirigé vers la connexion.",
            );
            await endSession("LOGOUT");
        } catch (e) {
            if (axios.isAxiosError(e)) {
                const detail = e.response?.data;
                setSessionError(
                    `Impossible de terminer toutes les sessions: ${String(detail ?? e.message)}`,
                );
            } else {
                setSessionError(`Erreur inattendue: ${String(e)}`);
            }
        } finally {
            setIsEndingSessions(false);
        }
    };

    const fullName = user
        ? `${capitalizeFirstLetter((user.first_name ?? "").trim())} ${capitalizeFirstLetter((user.last_name ?? "").trim())}`.trim()
        : "Utilisateur";
    const roleLabel = user?.privileges === "owner" ? "Propriétaire" : "Utilisateur";

    const [params] = useSearchParams();
    const requested = params.get("section");
    const section = requested === "notifications" || requested === "securite" || requested === "installation" || requested === "appareils"
        ? requested : "profil";
    useEffect(() => {
        if (section === "securite") return;
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setShowCurrentPassword(false);
        setShowNewPassword(false);
        setShowConfirmPassword(false);
        setPasswordError(null);
        setPasswordMessage(null);
    }, [section]);

    const sections = [
        { id: "profil", label: "Profil", icon: UserRound },
        { id: "notifications", label: "Notifications", icon: Bell },
        { id: "appareils", label: "Mes appareils", icon: MonitorSmartphone },
        { id: "installation", label: "Installation", icon: Download },
        { id: "securite", label: "Sécurité", icon: ShieldCheck },
    ];

    return (
        <main className="mx-auto my-8 w-[94%] max-w-5xl flex-1">
            <h1 className="mb-5 text-3xl font-bold tracking-tight">Paramètres</h1>
            <div className="grid items-start gap-5 lg:grid-cols-[270px_minmax(0,1fr)]">
                <aside className="min-w-0 space-y-4 rounded-2xl bg-base-200 p-3 shadow-md sm:p-4">
                    <div className="flex items-center gap-3 px-1">
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 font-bold uppercase text-primary">
                            {user?.first_name?.[0]}{user?.last_name?.[0]}
                        </span>
                        <div className="min-w-0">
                            <p className="truncate font-bold">{fullName}</p>
                            <p className="truncate text-sm opacity-70" title={user?.email}>{user?.email}</p>
                        </div>
                    </div>
                    <nav aria-label="Rubriques des paramètres" className="grid grid-cols-2 gap-1 rounded-xl bg-base-300 p-1 sm:grid-cols-5 lg:grid-cols-1 [&>a:last-child]:max-sm:col-span-2">
                        {sections.map(({ id, label, icon: Icon }) => (
                            <Link key={id} to={id === "profil" ? "/settings" : "/settings?section=" + id}
                                aria-current={section === id ? "page" : undefined}
                                className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2.5 text-xs font-semibold hover:bg-base-100/60 aria-[current=page]:bg-base-100 aria-[current=page]:text-primary aria-[current=page]:shadow-sm sm:flex-row sm:gap-2 sm:text-sm lg:justify-start lg:px-3">
                                <Icon size={18} /> {label}
                            </Link>
                        ))}
                    </nav>
                </aside>
                <section className="min-w-0 space-y-5 rounded-2xl bg-base-200 p-4 shadow-md sm:p-6">
                    {section === "notifications" && <NotificationPreferences key={user?.id} />}
                    {section === "installation" && <Installation />}
                    {section === "appareils" && <PushDevices key={user?.id} />}
                    {section === "profil" && <>
                        <h2 className="flex items-center gap-2 text-xl font-bold">
                            <UserRound size={21} className="text-primary" /> Mon profil
                        </h2>
                        {user && <dl className="divide-y divide-base-300 rounded-xl border border-base-300 bg-base-100 px-4 text-sm">
                            {[
                                ["Identifiant", "#" + user.id],
                                ["Adresse e-mail", user.email],
                                ["Inscription", formatDate(user.inscription_date ?? "")],
                                ["Rôle", roleLabel],
                            ].map(([label, value]) => (
                                <div key={label} className="flex flex-wrap justify-between gap-2 py-3">
                                    <dt className="opacity-70">{label}</dt>
                                    <dd className="font-medium [overflow-wrap:anywhere]">{value}</dd>
                                </div>
                            ))}
                        </dl>}
                        <div className="grid gap-4 sm:grid-cols-2">
                            {[
                                { label: "Prénom", value: firstName, update: setFirstName, complete: "given-name" },
                                { label: "Nom", value: lastName, update: setLastName, complete: "family-name" },
                            ].map(({ label, value, update, complete }) => (
                                <label key={complete} className="min-w-0 space-y-1.5 text-sm font-medium">
                                    <span>{label}</span>
                                    <input type="text" className="input w-full rounded-xl" autoComplete={complete}
                                        minLength={2} placeholder={label} value={value}
                                        onChange={event => update(event.target.value)} />
                                    {value.trim().length === 1 && <span className="text-xs text-error">2 caractères minimum</span>}
                                </label>
                            ))}
                        </div>
                        {profileMessage && <p role="status" className="text-sm">{profileMessage}</p>}
                        {profileError && <p role="alert" className="text-sm text-error">{profileError}</p>}
                        <div className="flex justify-end">
                            <button className="btn btn-primary" onClick={handleUpdateProfile} disabled={isProfileButtonDisabled}>
                                {isUpdatingProfile && <span className="loading loading-spinner loading-xs" />}
                                Enregistrer le profil
                            </button>
                        </div>
                    </>}
                    {section === "securite" && <>
                        <h2 className="flex items-center gap-2 text-xl font-bold">
                            <ShieldCheck size={21} className="text-primary" /> Sécurité
                        </h2>
                        <h3 className="text-xs font-bold tracking-wider uppercase opacity-70">Changer le mot de passe</h3>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {[
                                { id: "current", label: "Mot de passe actuel", value: currentPassword,
                                    update: setCurrentPassword, visible: showCurrentPassword, toggle: setShowCurrentPassword },
                                { id: "new", label: "Nouveau mot de passe", value: newPassword,
                                    update: setNewPassword, visible: showNewPassword, toggle: setShowNewPassword },
                                { id: "confirm", label: "Confirmer le mot de passe", value: confirmPassword,
                                    update: setConfirmPassword, visible: showConfirmPassword, toggle: setShowConfirmPassword },
                            ].map(({ id, label, value, update, visible, toggle }) => (
                                <div key={id} className="min-w-0 space-y-1.5 text-sm sm:first:col-span-2">
                                    <label className="font-medium" htmlFor={id}>{label}</label>
                                    <div className="relative">
                                        <input id={id} className="input w-full rounded-xl pr-12"
                                            type={visible ? "text" : "password"} value={value} minLength={6}
                                            autoComplete={id === "current" ? "current-password" : "new-password"}
                                            onChange={event => update(event.target.value)} />
                                        <button className="btn btn-ghost btn-sm btn-circle absolute top-1/2 right-1 z-10 -translate-y-1/2"
                                            aria-label={(visible ? "Masquer " : "Afficher ") + label.toLowerCase()}
                                            onClick={() => toggle(previous => !previous)}>
                                            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                                        </button>
                                    </div>
                                    {value && id === "confirm" && value !== newPassword ?
                                        <p className="text-xs text-error">Les mots de passe ne correspondent pas.</p> :
                                        value && value.length < 6 && <p className="text-xs text-error">6 caractères minimum</p>}
                                </div>
                            ))}
                        </div>
                        {passwordMessage && <p role="status" className="text-sm">{passwordMessage}</p>}
                        {passwordError && <p role="alert" className="text-sm text-error">{passwordError}</p>}
                        <div className="flex justify-end">
                            <button className="btn btn-primary h-auto py-2" onClick={handleUpdatePassword}
                                disabled={isPasswordButtonDisabled}>
                                {isUpdatingPassword && <span className="loading loading-spinner loading-xs" />}
                                Mettre à jour le mot de passe
                            </button>
                        </div>
                        <div className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-4">
                            <h3 className="flex items-center gap-2 font-semibold"><MonitorSmartphone size={19} /> Sessions</h3>
                            <p className="text-sm opacity-75">Cette action ferme toutes tes sessions, y compris celle de cet appareil.</p>
                            <button className="btn btn-error btn-outline h-auto max-w-full py-2"
                                onClick={handleEndAllSessions} disabled={isEndingSessions || !user}>
                                {isEndingSessions && <span className="loading loading-spinner loading-xs" />}
                                Se déconnecter de tous les appareils
                            </button>
                            {sessionMessage && <p role="status" className="text-sm">{sessionMessage}</p>}
                            {sessionError && <p role="alert" className="text-sm text-error">{sessionError}</p>}
                        </div>
                    </>}
                </section>
            </div>
        </main>
    );
}
