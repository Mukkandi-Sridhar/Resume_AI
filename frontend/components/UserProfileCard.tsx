"use client";

import { FormEvent, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useAuthStore } from "@/stores/useAuthStore";
import { useProfileStore } from "@/stores/useProfileStore";

type FormState = {
  fullName: string;
  targetRole: string;
  location: string;
  yearsExperience: string;
};

function normalize(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function UserProfileCard() {
  const { email } = useAuthStore();
  const { profile, saving, saveProfile } = useProfileStore();
  const [form, setForm] = useState<FormState>({
    fullName: "",
    targetRole: "",
    location: "",
    yearsExperience: ""
  });

  useEffect(() => {
    if (!profile) {
      return;
    }
    setForm({
      fullName: profile.full_name ?? "",
      targetRole: profile.target_role ?? "",
      location: profile.location ?? "",
      yearsExperience: profile.years_experience ? String(profile.years_experience) : ""
    });
  }, [profile]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const years = Number(form.yearsExperience);
    await saveProfile({
      full_name: normalize(form.fullName),
      target_role: normalize(form.targetRole),
      location: normalize(form.location),
      years_experience: Number.isFinite(years) && years > 0 ? years : null
    });
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className="lux-card rounded-2xl p-4"
    >
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Profile</p>
          <p className="text-xs text-slate-600">{email}</p>
        </div>
        <span className="rounded-full bg-ink px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white shadow">
          SaaS
        </span>
      </div>

      <form onSubmit={onSubmit} className="grid gap-2 sm:grid-cols-2">
        <input
          value={form.fullName}
          onChange={(event) => setForm((prev) => ({ ...prev, fullName: event.target.value }))}
          placeholder="Full name"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none transition focus:border-brand"
        />
        <input
          value={form.targetRole}
          onChange={(event) => setForm((prev) => ({ ...prev, targetRole: event.target.value }))}
          placeholder="Target role"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none transition focus:border-brand"
        />
        <input
          value={form.location}
          onChange={(event) => setForm((prev) => ({ ...prev, location: event.target.value }))}
          placeholder="Location"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none transition focus:border-brand"
        />
        <input
          value={form.yearsExperience}
          onChange={(event) => setForm((prev) => ({ ...prev, yearsExperience: event.target.value }))}
          placeholder="Years experience"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none transition focus:border-brand"
        />
        <button
          type="submit"
          className="rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand/90 sm:col-span-2"
          disabled={saving}
        >
          {saving ? "Saving..." : "Save Profile"}
        </button>
      </form>
    </motion.section>
  );
}
