import { ErrorNotice } from "~/components/ErrorNotice";
import {
    isRouteErrorResponse,
    Links,
    Meta,
    Outlet,
    Scripts,
    ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";
import "./app.css";
import { useEffect, useRef } from "react";
import { useAuthStore } from "./stores/auth";
import NotFound from "./components/404";
import { InstallationProvider } from "./components/installation";

export const links: Route.LinksFunction = () => [
    { rel: "icon", href: "/logo.ico" },
    { rel: "manifest", href: "/manifest.webmanifest" },
    { rel: "apple-touch-icon", sizes: "180x180", href: "/nestboard-180.png" },
    { rel: "preconnect", href: "https://fonts.googleapis.com" },
    {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
    },
    {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap",
    },
];

export function Layout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="fr" data-theme="neogendMain">
            <head>
                <meta charSet="utf-8" />
                <meta name="theme-color" content="#0c1c8c" />
                <meta name="apple-mobile-web-app-title" content="NestBoard" />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <Meta />
                <Links />
            </head>
            <body>
                {children}
                <ScrollRestoration />
                <Scripts />
            </body>
        </html>
    );
}

export default function App() {
    return (
        <>
            <AuthBootstrap />
            <InstallationProvider>
                <Outlet />
            </InstallationProvider>
        </>
    );
}

function AuthBootstrap() {
    const didRun = useRef(false);
    useEffect(() => {
        if (didRun.current) return;
        didRun.current = true;
        useAuthStore
            .getState()
            .ensureSession()
            .catch(() => {});
    }, []);
    return null;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
    if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;

    return (
        <main className="min-h-dvh grid place-items-center bg-base-200 p-4">
            <section className="card w-full max-w-md bg-base-100 shadow-sm">
                <div className="card-body">
                    <h1 className="card-title">Impossible d’afficher cette page</h1>
                    <ErrorNotice message="Un problème est survenu dans NestBoard. Recharge la page ou reviens à l’accueil." />
                    <div className="card-actions mt-3">
                        <button className="btn btn-primary" onClick={() => window.location.reload()}>
                            Recharger
                        </button>
                        <a className="btn btn-ghost" href="/">Retour à l’accueil</a>
                    </div>
                </div>
            </section>
        </main>
    );
}
