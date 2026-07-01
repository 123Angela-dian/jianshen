import StartButton from "@/components/StartButton";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      {/* Hero */}
      <section className="mx-auto flex max-w-3xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <span className="mb-4 rounded-full bg-brand/10 px-4 py-1 text-sm font-medium text-brand-dark">
          ✨ Built for women · Powered by AI
        </span>
        <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
          Your personal AI coach for a{" "}
          <span className="text-brand">healthier, stronger you</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg text-foreground/70">
          Answer a few quick questions and get a science-backed plan tailored to your
          body, your goal, and your routine — in under 2 minutes.
        </p>
        <div className="mt-8">
          <StartButton />
        </div>
        <p className="mt-3 text-sm text-foreground/50">
          No credit card to start · Free personalized assessment
        </p>

        {/* Social proof */}
        <div className="mt-12 flex flex-col items-center gap-2">
          <div className="flex -space-x-2">
            {["🧘‍♀️", "🏃‍♀️", "🏋️‍♀️", "🚴‍♀️", "💃"].map((e, i) => (
              <span
                key={i}
                className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-brand/10 text-lg"
              >
                {e}
              </span>
            ))}
          </div>
          <p className="text-sm text-foreground/60">
            <strong>120,000+</strong> women started their journey with Aura
          </p>
          <p className="text-sm text-amber-500">★★★★★ 4.8 / 5 average rating</p>
        </div>
      </section>

      {/* Value props */}
      <section className="border-t border-brand/10 bg-white/60 px-6 py-12">
        <div className="mx-auto grid max-w-4xl gap-8 sm:grid-cols-3">
          {[
            { icon: "🎯", title: "Personalized", text: "Calorie & timeline targets computed from your real metrics." },
            { icon: "📈", title: "Predictable", text: "See a realistic week-by-week projection to your goal." },
            { icon: "🔬", title: "Science-based", text: "Built on Mifflin-St Jeor BMR and safe deficit guidelines." },
          ].map((f) => (
            <div key={f.title} className="text-center">
              <div className="mb-2 text-3xl">{f.icon}</div>
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-foreground/60">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="px-6 py-6 text-center text-xs text-foreground/40">
        © 2026 Aura. A demo assessment funnel.
      </footer>
    </main>
  );
}
