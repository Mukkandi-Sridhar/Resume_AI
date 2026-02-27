"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/Button/Button";

export default function IntroPage() {
  return (
    <main className="min-h-screen bg-[#F8FAFC] selection:bg-brand/20 selection:text-brand">
      {/* Top Navbar */}
      <nav className="flex items-center justify-between border-b border-slate-200/60 bg-white/50 px-6 py-4 backdrop-blur-md md:px-12 fixed top-0 w-full z-50">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-brand text-xs font-bold text-white shadow-sm">
            R
          </div>
          <span className="font-display text-[15px] font-semibold tracking-tight text-ink">RecruiterAI</span>
        </div>
        <div>
          <Link href="/auth">
            <Button variant="ghost" size="sm" className="text-slate-600 hover:text-ink">Log in</Button>
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden pt-16 md:flex-row md:pt-0">

        {/* Left Content */}
        <div className="relative z-10 flex w-full flex-col items-start justify-center px-6 md:w-1/2 md:pl-16 lg:pl-24 xl:pl-32">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          >
            <h1 className="font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl md:text-6xl lg:text-[64px] lg:leading-[1.1]">
              Your AI Recruiter.<br />Your Perfect Resume.
            </h1>
            <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-slate-600 md:text-lg">
              Talk naturally. Watch your resume build itself. Stop fighting with templates and let our AI extract your best experience automatically.
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Link href="/auth">
                <Button variant="primary" size="lg" className="h-12 px-8 text-[15px]">Start Building</Button>
              </Link>
              <Link href="/dashboard">
                <Button variant="secondary" size="lg" className="h-12 px-8 text-[15px] bg-white border-slate-200">Open Dashboard</Button>
              </Link>
            </div>
          </motion.div>
        </div>

        {/* Right Visual Area */}
        <div className="relative mt-16 flex w-full items-center justify-center px-6 md:mt-0 md:w-1/2 md:px-12">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.2, ease: "easeOut" }}
            className="relative w-full max-w-lg aspect-square"
          >
            {/* Abstract Gradient Composition */}
            <div className="absolute left-1/2 top-1/2 h-[120%] w-[120%] -translate-x-1/2 -translate-y-1/2">
              <div className="absolute left-[10%] top-[20%] h-[300px] w-[300px] rounded-full bg-brand/20 blur-[80px]" />
              <div className="absolute bottom-[20%] right-[10%] h-[250px] w-[250px] rounded-full bg-accent/20 blur-[60px]" />
            </div>

            {/* Mock Wireframe overlay for premium tech feel */}
            <div className="absolute inset-0 rounded-2xl border border-white/40 bg-white/20 shadow-2xl backdrop-blur-xl flex items-center justify-center overflow-hidden">
              <div className="w-full h-full p-8 flex flex-col gap-4 opacity-50">
                <div className="w-1/3 h-4 rounded-full bg-slate-300" />
                <div className="w-full h-32 rounded-lg bg-slate-200/50" />
                <div className="w-2/3 h-4 rounded-full bg-slate-300" />
                <div className="w-full h-12 rounded-lg bg-slate-200/50" />
              </div>
            </div>
          </motion.div>
        </div>

      </section>
    </main>
  );
}
