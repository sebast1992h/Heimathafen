import Link from "next/link";

/** Umschalter oben im Bereich „Listen“. Vorlagen sehen nur Eltern (bzw. entsperrt). */
export function ListTabs({ on, canEdit }: { on: "listen" | "packen" | "vorlagen"; canEdit: boolean }) {
  const tabs = [["listen", "/listen", "Listen"], ["packen", "/listen/packen", "Packlisten"], ["vorlagen", "/listen/vorlagen", "Vorlagen"]] as const;
  return (
    <div className="viewswitch listtabs" role="tablist" aria-label="Listen und Packlisten">
      {tabs.filter(([k]) => k !== "vorlagen" || canEdit).map(([k, href, label]) => (
        <Link key={k} role="tab" aria-selected={on === k} className={`pill${on === k ? " on" : ""}`} href={href}>{label}</Link>
      ))}
    </div>
  );
}
