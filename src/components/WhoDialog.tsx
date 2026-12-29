"use client";
import { useEffect } from "react";
import { Avatar } from "./Avatar";
import { ModalShell } from "./Modal";
import { colorVars } from "@/lib/colors";
import type { Person } from "@/lib/types";

const IDLE_MS = 60_000; // ein offener Dialog hält am Wanddisplay das Aktualisieren an, deshalb nicht ewig stehen lassen

/** „Wer war’s?“: Allgemeine Aufgaben gehören niemandem, die Punkte bekommt, wer hier angetippt wird. */
export function WhoDialog({ task, points, people, onPick, onClose }: { task: string; points: number; people: Person[]; onPick: (id: number) => void; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, IDLE_MS);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <ModalShell title="Wer war’s?" onClose={onClose}>
      <p className="whotask"><b>{task}</b><span className="coins"><i className="coin" />+{points}</span></p>
      <div className="whogrid">
        {people.map((p) => (
          <button type="button" key={p.id} style={colorVars(p.colorKey)} onClick={() => onPick(p.id)}>
            <Avatar p={p} size="lg" /><b>{p.name}</b>
          </button>
        ))}
      </div>
    </ModalShell>
  );
}
