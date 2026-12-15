import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { BR_STATES } from "@/lib/utils";

export function CampaignFields({
  categories,
  d = {},
}: {
  categories: { id: string; name: string }[];
  d?: Record<string, string>;
}) {
  return (
    <>
      <Field id="title" label="Título" hint="Claro e específico. Ex.: Cirurgia ortopédica para a cadela Mel." required>
        <Input id="title" name="title" required minLength={8} maxLength={140} defaultValue={d.title} />
      </Field>
      <Field id="summary" label="Resumo" hint="Uma ou duas frases que aparecem no card da campanha." required>
        <Textarea id="summary" name="summary" required minLength={20} maxLength={300} rows={2} defaultValue={d.summary} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="category_id" label="Categoria" required>
          <Select id="category_id" name="category_id" required defaultValue={d.category_id ?? ""}>
            <option value="" disabled>Selecione</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field id="goal" label="Meta (R$)" hint="Valor total necessário." required>
          <Input id="goal" name="goal" inputMode="decimal" required placeholder="5.000,00" defaultValue={d.goal} />
        </Field>
      </div>
      <Field id="need_description" label="Qual é a necessidade?" required>
        <Textarea id="need_description" name="need_description" required minLength={20} maxLength={5000} defaultValue={d.need_description} />
      </Field>
      <Field id="objective" label="Objetivo" hint="O que será feito com o dinheiro." required>
        <Textarea id="objective" name="objective" required minLength={10} maxLength={2000} rows={3} defaultValue={d.objective} />
      </Field>
      <Field id="story" label="História" hint="Conte com honestidade. Não exagere nem use imagens que não sejam reais." required>
        <Textarea id="story" name="story" required minLength={50} maxLength={20000} rows={8} defaultValue={d.story} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[1fr_120px_1fr]">
        <Field id="city" label="Cidade" required><Input id="city" name="city" required defaultValue={d.city} /></Field>
        <Field id="state" label="UF" required>
          <Select id="state" name="state" required defaultValue={d.state ?? ""}>
            <option value="" disabled>UF</option>
            {BR_STATES.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
          </Select>
        </Field>
        <Field id="ends_at" label="Encerramento (opcional)"><Input id="ends_at" name="ends_at" type="date" defaultValue={d.ends_at} /></Field>
      </div>
      <Field id="surplus_policy" label="Se sobrar dinheiro (opcional)" hint="Se vazio, vale a regra padrão da Política de Doações.">
        <Textarea id="surplus_policy" name="surplus_policy" maxLength={2000} rows={2} defaultValue={d.surplus_policy} />
      </Field>
    </>
  );
}
