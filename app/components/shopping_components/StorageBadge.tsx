import { Snowflake } from "lucide-react";

const destinations = {
    fridge: {
        label: "Frigo",
        Icon: Snowflake,
        tone: "bg-sky-100 text-sky-900 ring-sky-300/60",
    },
} as const;

export default function StorageBadge({ destination }: { destination: keyof typeof destinations }) {
    const { label, Icon, tone } = destinations[destination];
    return (
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${tone}`}>
            <Icon size={14} aria-hidden="true" />
            {label}
        </span>
    );
}
