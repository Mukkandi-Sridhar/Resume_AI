"use client";

import { FormEvent, useEffect, useState } from "react";
import { getProfile, updateProfile } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useProfileStore } from "@/stores/useProfileStore";
import { Button } from "@/components/ui/Button/Button";
import { motion, AnimatePresence } from "framer-motion";

interface ProfileModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function ProfileModal({ isOpen, onClose }: ProfileModalProps) {
    const { email, fullName, logout, csrfToken } = useAuthStore();
    const { profile, loadProfile } = useProfileStore();

    const [saving, setSaving] = useState(false);
    const [targetRole, setTargetRole] = useState("");
    const [experienceOptions, setExperienceOptions] = useState<number | "">("");

    useEffect(() => {
        if (isOpen) {
            if (profile) {
                setTargetRole(profile.target_role || "");
                setExperienceOptions(profile.years_experience || "");
            } else {
                void loadProfile().then(() => {
                    const p = useProfileStore.getState().profile;
                    if (p) {
                        setTargetRole(p.target_role || "");
                        setExperienceOptions(p.years_experience || "");
                    }
                });
            }
        }
    }, [isOpen, profile, loadProfile]);

    async function handleLogout() {
        await logout();
        window.location.href = "/auth";
    }

    async function handleSave(e: FormEvent) {
        e.preventDefault();
        setSaving(true);
        try {
            await updateProfile(
                {
                    target_role: targetRole || null,
                    years_experience: typeof experienceOptions === "number" ? experienceOptions : null,
                },
                csrfToken
            );
            await loadProfile();
            onClose();
        } catch (err) {
            console.error("Failed to update profile", err);
        } finally {
            setSaving(false);
        }
    }

    if (!isOpen) return null;

    const userInitial = (profile?.full_name || fullName || email || "U").charAt(0).toUpperCase();

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 backdrop-blur-sm p-4">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/50">
                        <h2 className="font-display text-lg font-semibold text-ink">Account Settings</h2>
                        <button
                            onClick={onClose}
                            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                        </button>
                    </div>

                    <div className="px-6 py-6 space-y-8">
                        {/* Profile Preview */}
                        <div className="flex items-center gap-4">
                            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-xl font-semibold text-white shadow-sm">
                                {userInitial}
                            </div>
                            <div>
                                <h3 className="font-semibold text-ink text-base">{profile?.full_name || fullName || "User"}</h3>
                                <p className="text-sm text-slate-500">{email}</p>
                            </div>
                        </div>

                        {/* Edit Form */}
                        <form id="profile-form" onSubmit={handleSave} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                                    Target Role
                                </label>
                                <input
                                    type="text"
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand focus:ring-1 focus:ring-brand"
                                    placeholder="e.g. Senior Product Designer"
                                    value={targetRole}
                                    onChange={(e) => setTargetRole(e.target.value)}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                                    Years of Experience
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    max="50"
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand focus:ring-1 focus:ring-brand"
                                    placeholder="e.g. 5"
                                    value={experienceOptions}
                                    onChange={(e) => setExperienceOptions(e.target.value ? Number(e.target.value) : "")}
                                />
                            </div>
                        </form>
                    </div>

                    {/* Footer Actions */}
                    <div className="flex flex-col-reverse sm:flex-row items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-4 gap-3">
                        <button
                            type="button"
                            onClick={() => void handleLogout()}
                            className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
                            Sign Out
                        </button>

                        <div className="flex w-full sm:w-auto items-center gap-2">
                            <Button type="button" variant="ghost" onClick={onClose} className="w-full sm:w-auto text-slate-600">
                                Cancel
                            </Button>
                            <Button type="submit" form="profile-form" variant="primary" disabled={saving} className="w-full sm:w-auto">
                                {saving ? "Saving..." : "Save Changes"}
                            </Button>
                        </div>
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );
}
