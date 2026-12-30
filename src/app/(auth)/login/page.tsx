import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { getContext, hasFamily } from "@/lib/auth";
import { login } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!hasFamily()) redirect("/setup");
  if (await getContext()) redirect("/");
  return (
    <main className="auth">
      <div className="authcard">
        <div className="brand">⚓</div>
        <h1>Heimathafen</h1>
        <p className="lead">Melde dich an.</p>
        <ActionForm action={login} submitLabel="Anmelden">
          <label className="field"><span className="lbl">E-Mail</span><input type="email" name="email" required autoComplete="email" /></label>
          <label className="field"><span className="lbl">Passwort</span><input type="password" name="password" required autoComplete="current-password" /></label>
          <label className="check"><input type="checkbox" name="display" /> Dieses Gerät ist das Wanddisplay</label>
        </ActionForm>
        <details className="forgot">
          <summary>Passwort vergessen?</summary>
          <p><b>Ein anderes Elternteil setzt es neu:</b> Zahnrad ⚙️ → Familie → Bearbeiten. Das geht auf seinem Gerät oder am Wanddisplay nach der PIN.</p>
          <p><b>Niemand kommt mehr hinein?</b> Dann auf dem Server diesen Befehl ausführen, mit deiner E-Mail-Adresse:</p>
          <code>docker exec heimathafen node reset-password.mjs name@beispiel.de</code>
          <p>Er zeigt ein neues Passwort an. In Portainer geht das unter Containers → heimathafen → Console, dort ohne „docker exec heimathafen“.</p>
        </details>
      </div>
    </main>
  );
}
