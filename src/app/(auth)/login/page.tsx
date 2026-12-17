import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { getContext, hasFamily } from "@/lib/auth";
import { login } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!hasFamily()) redirect("/setup");
  if (await getContext()) redirect("/kalender");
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
      </div>
    </main>
  );
}
