"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ensureSession } from "@/lib/client-api";

export default function StartButton({
  label = "Start my free quiz",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function start() {
    setLoading(true);
    try {
      await ensureSession();
      router.push("/quiz");
    } catch {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={start}
      disabled={loading}
      className={`rounded-full bg-brand px-8 py-4 text-lg font-semibold text-white shadow-lg shadow-brand/30 transition hover:bg-brand-dark disabled:opacity-60 ${className}`}
    >
      {loading ? "Loading…" : label}
    </button>
  );
}
