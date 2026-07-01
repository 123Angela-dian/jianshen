import type { Choice } from "@/lib/funnel-content";

export default function ChoiceCard({
  choice,
  selected,
  onClick,
  disabled,
}: {
  choice: Choice;
  selected: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center gap-4 rounded-2xl border-2 bg-white px-5 py-4 text-left transition disabled:opacity-60 ${
        selected
          ? "border-brand shadow-md shadow-brand/20"
          : "border-transparent hover:border-brand/40"
      }`}
    >
      <span className="text-2xl">{choice.emoji}</span>
      <span className="flex-1">
        <span className="block font-semibold">{choice.label}</span>
        {choice.desc && (
          <span className="block text-sm text-foreground/55">{choice.desc}</span>
        )}
      </span>
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
          selected ? "border-brand bg-brand text-white" : "border-foreground/20"
        }`}
      >
        {selected ? "✓" : ""}
      </span>
    </button>
  );
}
