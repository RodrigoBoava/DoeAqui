import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = { title: "Sobre", description: brand.description };

export default function AboutPage() {
  return (
    <InfoPage title={`Sobre o ${brand.name}`} intro={brand.description}>
      <h2>Por que existimos</h2>
      <p>
        Muita gente quer ajudar, mas não sabe em quem confiar. E muita gente que precisa de ajuda (uma pessoa doente, uma
        família, quem resgata animais, uma ONG do bairro) não tem como mostrar, com clareza, que o pedido é real e como
        cada doação foi usada. Nascemos para resolver essas duas pontas: tornar a doação simples e a prestação de contas
        visível.
      </p>
      <h2>Como somos organizados</h2>
      <p>
        A missão social é conduzida por uma <strong>associação sem fins lucrativos</strong>, responsável por receber as
        doações em conta institucional e destiná-las às campanhas, com contabilidade própria e prestação de contas.
      </p>
      <p>
        A tecnologia é desenvolvida e mantida por uma <strong>empresa separada</strong>, contratada pela associação.
        Patrimônio, contas bancárias e receitas das duas entidades não se misturam: doações nunca são receita da
        empresa de tecnologia.
      </p>
      <h2>Para todo mundo que precisa de ajuda</h2>
      <p>
        Aqui cabem todas as causas: o tratamento de um pai doente, a cirurgia de um cachorro resgatado, uma criança que
        precisa de equipamento, uma família que perdeu tudo numa enchente, uma ONG que mantém um abrigo. Qualquer pessoa
        com CPF pode criar uma arrecadação, assim como ONGs, canis, protetores e outras instituições.
      </p>
      <p>
        O que é igual para todos é o rigor: quem pede passa por verificação, cada campanha é revisada antes de ir ao ar
        e cada real arrecadado tem prestação de contas pública.
      </p>
    </InfoPage>
  );
}
