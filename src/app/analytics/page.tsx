
"use client";

import { useEffect, useMemo, useState } from "react";
import {
    getAnalyticsEvents,
    type CivicEvent,
} from "../../lib/analytics";

export default function AnalyticsPage() {
    const [events, setEvents] = useState<CivicEvent[]>([]);

    const [isRefreshing, setIsRefreshing] = useState(false);
    const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

    const loadAnalytics = () => {
        setIsRefreshing(true);

        setEvents(getAnalyticsEvents());
        setLastRefreshed(new Date());

        setIsRefreshing(false);
    };

    useEffect(() => {
        loadAnalytics();
    }, []);

    const metrics = useMemo(() => {
        const sessions = new Set(events.map((event) => event.sessionId));

        const count = (name: string) =>
            events.filter((event) => event.eventName === name).length;

        const languageEvents = events.filter(
            (event) => event.eventName === "language_selected"
        );

        const serviceEvents = events.filter(
            (event) => event.eventName === "service_selected"
        );

        const feedbackEvents = events.filter(
            (event) => event.eventName === "feedback_submitted"
        );

        const groupBy = (
            items: CivicEvent[],
            property: string
        ): Record<string, number> => {
            return items.reduce((result, event) => {
                const value = String(event.properties[property] ?? "Unknown");
                result[value] = (result[value] || 0) + 1;
                return result;
            }, {} as Record<string, number>);
        };

        const positiveFeedback = feedbackEvents.filter(
            (event) => event.properties.helpful === true
        ).length;

        const negativeFeedback = feedbackEvents.filter(
            (event) => event.properties.helpful === false
        ).length;

        const tokenStarted = count("token_booking_started");
        const tokenCompleted = count("token_booking_completed");

        return {
            totalEvents: events.length,
            totalSessions: sessions.size,
            guidanceCompleted: count("guidance_completed"),
            tokenStarted,
            tokenCompleted,
            tokenRate: tokenStarted
                ? Math.round((tokenCompleted / tokenStarted) * 100)
                : 0,
            positiveFeedback,
            negativeFeedback,
            feedbackTotal: feedbackEvents.length,
            helpfulRate: feedbackEvents.length
                ? Math.round((positiveFeedback / feedbackEvents.length) * 100)
                : 0,
            languages: groupBy(languageEvents, "language"),
            services: groupBy(serviceEvents, "serviceCategory"),
        };
    }, [events]);

    const cardClass =
        "rounded-2xl border border-cyan-400/20 bg-[#101e30] p-5";

    const barClass =
        "h-2 overflow-hidden rounded-full bg-slate-700";

    const renderBreakdown = (data: Record<string, number>) => {
        const entries = Object.entries(data);
        const maximum = Math.max(...entries.map(([, value]) => value), 1);

        if (!entries.length) {
            return <p className="text-sm text-slate-500">No data recorded yet.</p>;
        }

        return (
            <div className="space-y-4">
                {entries.map(([name, value]) => (
                    <div key={name}>
                        <div className="mb-2 flex justify-between text-sm">
                            <span className="text-slate-300">{name}</span>
                            <span className="text-cyan-300">{value}</span>
                        </div>
                        <div className={barClass}>
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500"
                                style={{ width: `${(value / maximum) * 100}%` }}
                            />
                        </div>
                    </div>
                ))}
            </div>
        );
    };

    return (
        <main className="min-h-screen bg-[#071321] px-5 py-10 text-white sm:px-8">
            <div className="mx-auto max-w-6xl">
                <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
                            CivicDisha Admin
                        </p>
                        <h1 className="mt-2 text-3xl font-semibold">
                            Analytics Dashboard
                        </h1>
                        <p className="mt-2 text-sm text-slate-400">
                            Understand citizen interactions and prototype activity.
                        </p>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                        <button
                            onClick={loadAnalytics}
                            disabled={isRefreshing}
                            className="flex items-center gap-2 rounded-xl border border-cyan-400/30 px-5 py-3 text-sm font-medium text-cyan-300 transition hover:bg-cyan-400/10 disabled:opacity-60"
                        >
                            <span className={isRefreshing ? "animate-spin" : ""}>
                                ↻
                            </span>
                            {isRefreshing ? "Refreshing..." : "Refresh data"}
                        </button>

                        {lastRefreshed && (
                            <div className="text-right">
                                <p className="text-xs font-medium text-emerald-400">
                                    ✓ Data refreshed
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                    Last refreshed: {lastRefreshed.toLocaleTimeString()}
                                </p>
                            </div>
                        )}
                    </div>
                </header>

                <div className="mb-8 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4">
                    <p className="text-sm font-semibold text-amber-300">
                        Prototype analytics · Local browser data
                    </p>
                    <p className="mt-1 text-xs leading-6 text-slate-300">
                        These figures represent events stored in this browser only.
                        They are not aggregated across kiosks and do not represent
                        verified real-world government service outcomes.
                    </p>
                </div>

                <section>
                    <h2 className="mb-4 text-lg font-semibold">
                        Current Prototype Activity
                    </h2>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {[
                            ["Unique Sessions", metrics.totalSessions],
                            ["Total Events", metrics.totalEvents],
                            ["Guidance Reached", metrics.guidanceCompleted],
                            ["Feedback Responses", metrics.feedbackTotal],
                        ].map(([label, value]) => (
                            <div key={String(label)} className={cardClass}>
                                <p className="text-sm text-slate-400">{label}</p>
                                <p className="mt-3 text-3xl font-semibold text-cyan-300">
                                    {value}
                                </p>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="mt-10 grid gap-5 lg:grid-cols-2">
                    <div className={cardClass}>
                        <h3 className="mb-5 text-lg font-semibold">
                            Language Distribution
                        </h3>
                        {renderBreakdown(metrics.languages)}
                        <p className="mt-4 text-xs text-slate-500">
                            Based on language selection events.
                        </p>
                    </div>

                    <div className={cardClass}>
                        <h3 className="mb-5 text-lg font-semibold">
                            Popular Services
                        </h3>
                        {renderBreakdown(metrics.services)}
                        <p className="mt-4 text-xs text-slate-500">
                            Based on service selection events.
                        </p>
                    </div>
                </section>

                <section className="mt-10">
                    <h2 className="mb-4 text-lg font-semibold">
                        Workflow Performance
                    </h2>

                    <div className="grid gap-5 sm:grid-cols-2">
                        <div className={cardClass}>
                            <h3 className="text-sm text-slate-400">
                                Token Booking Funnel
                            </h3>
                            <div className="mt-5 flex justify-between">
                                <div>
                                    <p className="text-xs text-slate-500">Started</p>
                                    <p className="mt-1 text-2xl font-semibold">
                                        {metrics.tokenStarted}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500">Completed</p>
                                    <p className="mt-1 text-2xl font-semibold text-cyan-300">
                                        {metrics.tokenCompleted}
                                    </p>
                                </div>
                            </div>
                            <p className="mt-5 text-sm text-slate-300">
                                Completion rate:{" "}
                                <span className="font-semibold text-cyan-300">
                                    {metrics.tokenRate}%
                                </span>
                            </p>
                            <p className="mt-2 text-xs text-slate-500">
                                Prototype token bookings are simulated, not connected
                                to a government queue.
                            </p>
                        </div>

                        <div className={cardClass}>
                            <h3 className="text-sm text-slate-400">
                                Citizen Feedback
                            </h3>
                            <div className="mt-5 flex justify-between">
                                <div>
                                    <p className="text-xs text-slate-500">Helpful</p>
                                    <p className="mt-1 text-2xl font-semibold text-emerald-300">
                                        {metrics.positiveFeedback}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500">Needs improvement</p>
                                    <p className="mt-1 text-2xl font-semibold text-rose-300">
                                        {metrics.negativeFeedback}
                                    </p>
                                </div>
                            </div>
                            <p className="mt-5 text-sm text-slate-300">
                                Helpful response rate:{" "}
                                <span className="font-semibold text-emerald-300">
                                    {metrics.helpfulRate}%
                                </span>
                            </p>
                        </div>
                    </div>
                </section>

                <section className="mt-12">
                    <h2 className="mb-4 text-lg font-semibold">
                        Proposed Pilot Targets
                    </h2>
                    <p className="mb-5 text-xs text-slate-500">
                        These are proposed evaluation goals, not measured results
                        or official benchmarks.
                    </p>

                    <div className="overflow-hidden rounded-2xl border border-cyan-400/20">
                        {[
                            ["Guidance completion rate", "≥ 85%"],
                            ["Document readiness rate", "≥ 85%"],
                            ["Average guidance time", "≤ 3 minutes"],
                            ["Language accessibility", "≥ 90%"],
                            ["Navigation accuracy", "≥ 95%"],
                            ["Token workflow completion", "≥ 85%"],
                        ].map(([name, target]) => (
                            <div
                                key={name}
                                className="flex justify-between gap-4 border-b border-white/10 bg-[#101e30] px-5 py-4 last:border-0"
                            >
                                <span className="text-sm text-slate-300">{name}</span>
                                <span className="whitespace-nowrap text-sm font-semibold text-cyan-300">
                                    {target}
                                </span>
                            </div>
                        ))}
                    </div>

                    <p className="mt-4 text-xs leading-6 text-slate-500">
                        Document readiness requires citizen survey data. Guidance
                        duration requires timing instrumentation. Navigation accuracy
                        requires human auditing. These cannot be established from
                        current prototype events alone.
                    </p>
                </section>

                <footer className="mt-12 border-t border-white/10 pt-6 text-center">
                    <p className="text-xs text-slate-500">
                        CivicDisha · Analytics Dashboard · Demonstration Prototype
                    </p>
                </footer>
            </div>
        </main>
    );
}
