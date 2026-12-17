import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { hasFamily } from "@/lib/auth";
import { setup } from "@/app/actions";

export const dynamic = "force-dynamic";

export default function SetupPage() {
  if (hasFamily()) redirect("/login");
  return (
    <main className="auth">
      <div className="authcard">
        <div className="brand">⚓</div>
        <h1>Willkommen im Heimathafen</h1>
        <p className="lead">Richte deine Familie ein. Du wirst der erste Admin. Weitere Profile legst du danach an.</p>
        <ActionForm action={setup} submitLabel="Loslegen">
          <label className="field"><span className="lbl">Familienname</span><input name="family" placeholder="Familie Heine" required /></label>
          <label className="field"><span className="lbl">Dein Name</span><input name="name" required autoComplete="name" /></label>
          <label className="field"><span className="lbl">E-Mail</span><input type="email" name="email" required autoComplete="email" /></label>
          <label className="field"><span className="lbl">Passwort</span><input type="password" name="password" minLength={8} required autoComplete="new-password" /><small className="hint">Mindestens 8 Zeichen.</small></label>
          <label className="field"><span className="lbl">PIN zum Entsperren</span><input name="pin" inputMode="numeric" pattern="\d{4,8}" required autoComplete="off" /><small className="hint">4 bis 8 Ziffern. Damit schaltest du am Wanddisplay das Bearbeiten frei.</small></label>
        </ActionForm>
      </div>
    </main>
  );
}
