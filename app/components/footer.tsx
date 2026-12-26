import { Link } from "react-router";
import { versionLabel } from "~/releases/version";
import { useAuthStore } from "~/stores/auth";

export default function Footer() {
    const apiVersion = useAuthStore(state => state.user?.app_version);
    const currentVersion = versionLabel(apiVersion, import.meta.env.VITE_REACT_APP_VERSION, import.meta.env.DEV);

    return (
        <footer className="w-full bg-base-300 text-center py-4 mt-8">
            <p className="text-sm text-gray-600">
                &copy; {new Date().getFullYear()} NestBoard. Tous droits réservés.
                <span className="hidden md:inline"> • </span>
                <Link to="/whats_new" className="block md:inline text-xs mt-1 text-primary hover:underline"
                    aria-label={currentVersion ? `Quoi de neuf ? Version ${currentVersion}` : "Quoi de neuf ?"}>
                    {currentVersion ? `Version ${currentVersion}` : "Quoi de neuf ?"}
                </Link>
            </p>
        </footer>
    );
}
