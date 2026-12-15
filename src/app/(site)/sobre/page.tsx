import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { InfoPage } from "@/components/layout/info-page";

export const metadata: Metadata = { title: "Sobre", description: brand.description };

export default function AboutPage() {
  return (
    <InfoPage title={`Sobre o ${brand.name}`} intro={brand.description}>
      <h2>Por que existimos</h2>
      <p>
        Muita gente quer ajudar, mas não sabe em quem confiar. E muitas organizações sérias não têm estrutura para
        mostrar, com clareza, como usam cada doação. Nascemos para resolver essas duas pontas: tornar a doação simples
        e a prestação de contas visível.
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
      <h2>Começamos pela proteção animal</h2>
      <p>
        O lançamento é dedicado a canis, ONGs e protetores independentes: resgates, tratamentos, cirurgias,
        medicamentos, alimentação, abrigos, castração, reabilitação e adoção. A plataforma foi construída para receber
        outras causas no futuro, como crianças, educação, saúde e emergências, com o mesmo rigor de verificação.
      </p>
    </InfoPage>
  );
}
