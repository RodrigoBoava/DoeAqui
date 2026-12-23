import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { BR_STATES } from "@/lib/utils";

/** `person`: textos para pessoa física (quem cria uma arrecadação com CPF). */
export function OrgPublicFields({ defaults, person = false }: { defaults?: Record<string, string>; person?: boolean }) {
  const d = defaults ?? {};
  return (
    <>
      <Field
        id="public_name"
        label={person ? "Seu nome público" : "Nome público"}
        hint={person ? "Como você aparecerá como responsável pela arrecadação. Ex.: Maria Souza." : "Como a organização aparecerá nas campanhas."}
        required
      >
        <Input id="public_name" name="public_name" required maxLength={160} defaultValue={d.public_name} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
        <Field id="city" label="Cidade" required>
          <Input id="city" name="city" required maxLength={120} defaultValue={d.city} />
        </Field>
        <Field id="state" label="UF" required>
          <Select id="state" name="state" required defaultValue={d.state ?? ""}>
            <option value="" disabled>UF</option>
            {BR_STATES.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
          </Select>
        </Field>
      </div>
      <Field
        id="description"
        label={person ? "Sobre você (opcional)" : "Descrição da atividade"}
        hint={person ? "Uma apresentação curta. A história da arrecadação você conta na próxima etapa." : "Quem vocês atendem, há quanto tempo, como trabalham."}
      >
        <Textarea id="description" name="description" maxLength={5000} rows={5} defaultValue={d.description} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="website" label="Site (opcional)">
          <Input id="website" name="website" type="url" placeholder="https://" defaultValue={d.website} />
        </Field>
        <Field id="instagram" label="Instagram (opcional)">
          <Input id="instagram" name="instagram" placeholder="@perfil" defaultValue={d.instagram} />
        </Field>
      </div>
    </>
  );
}
