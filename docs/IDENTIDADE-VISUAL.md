# Identidade visual — DoeAqui

**Nome:** DoeAqui · **Assinatura:** SOLIDARIEDADE QUE TRANSFORMA · **Slogan:** "Sua ajuda pode mudar uma história."

Personalidade: acolhedora, solidária, moderna, transparente, confiável, segura e humana. Séria sem ser fria; emocional sem ser infantil.

## Logotipo

| Arquivo (`public/brand/`) | Uso |
|---|---|
| `logo-horizontal.svg` | Versão principal, fundos claros (selo + nome + assinatura) |
| `logo-horizontal-white.svg` | Fundos escuros (nome em azul-claro, assinatura em cinza-claro) |
| `logo-compact.svg` | Selo + nome, sem assinatura (espaços pequenos) |
| `logo-stacked.svg` | Versão centralizada (impressos, redes sociais, capas) |
| `symbol.svg` | Só o selo (avatar de redes, ícone) |
| `icon-192.png`, `icon-512.png` | Ícones do app (manifesto) |

No site, use o componente `<Logo />` (`src/components/brand/logo.tsx`), que desenha o selo em SVG e o nome em texto com a fonte da marca. O favicon é `src/app/icon.svg` (traço mais grosso para ficar legível em 16 px) e o ícone do iPhone é `src/app/apple-icon.png`.

**Selo:** quadrado arredondado azul-claro (`#E8EFFE`) com o coração e o aperto de mão em traço azul royal (`#2563EB`): duas mãos que se encontram dentro de um coração, ou seja, quem doa e quem recebe.

**Regras:** mantenha uma área de respiro ao redor igual a metade da altura do selo. Não distorça, não gire, não aplique sombra nem gradiente e não troque as cores fora das versões acima. Tamanho mínimo do logotipo horizontal: 120 px de largura.

### Exclusividade do símbolo
O desenho do coração com aperto de mão parte de um ícone aberto (Lucide "heart-handshake", licença ISC; aviso em `public/brand/LICENSE-icone.txt`). O uso é livre e legal, mas **o mesmo ícone pode ser usado por qualquer pessoa**, o que limita a proteção da marca figurativa. Antes do registro no INPI, avalie com o advogado e, se necessário, encomende um redesenho exclusivo do traço mantendo o mesmo conceito. O nome "DoeAqui" (marca nominativa) não depende disso.

## Cores

| Cor | Hex | Token CSS | Uso |
|---|---|---|---|
| Azul royal | `#2563EB` | `hope` | Cor principal: botões, links, progresso, nome no logotipo |
| Azul royal escuro | `#1D4ED8` | `hope-700` | Hover, textos de destaque sobre azul-claro |
| Azul-claro | `#EFF6FF` / `#E8EFFE` | `hope-50` | Fundos de destaque, selo do logotipo |
| Azul-marinho | `#0F2A5C` | `trust` | Títulos, rodapé, áreas institucionais |
| Branco | `#FFFFFF` | — | Cartões, cabeçalho, clareza |
| Cinza-claro | `#F5F7FA` | `offwhite` | Fundo das páginas |
| Divisória | `#E2E8F0` | `line` | Bordas e separadores |
| Laranja | `#F97316` | `warmth` | Só detalhes (pontos, marcadores) |
| Laranja de ação | `#C94D0B` | `warmth-600` | Botões "Doar" (texto branco, contraste AA 4,6:1) |

Contrastes conferidos (WCAG AA): branco sobre `#2563EB` 5,2:1; `#2563EB` sobre cinza-claro 4,8:1; nome em `#93C5FD` sobre o rodapé azul-marinho 7,7:1.

O laranja é escasso de propósito: aparece onde a pessoa doa. Não use laranja puro como cor de texto em fundo claro. Os nomes técnicos dos tokens (`hope`, `trust`, `warmth`) foram mantidos do projeto original para não alterar centenas de classes.

## Tipografia
- **Títulos e logotipo:** Plus Jakarta Sans (700–800)
- **Texto:** Inter (400–600)

As duas são servidas pelo próprio site, em `src/app/fonts/` (licença SIL OFL, arquivos de licença incluídos), sem depender do Google Fonts.

## Componentes
- **Botões** (`src/components/ui/button.tsx`): `primary` (verde), `accent` (laranja, só para doar), `institutional` (verde-tinta), `outline`, `ghost`, `danger`, `link`.
- **Cards de campanha:** borda suave, leve elevação ao passar o mouse e chamada "Conhecer e doar" em laranja.
- **Filtro por causa:** botões arredondados com ícone (Animais, Saúde e doenças, Crianças…); o ativo fica azul preenchido.
- **Dashboards:** menu lateral em cartão com o selo e destaque da seção atual.
- **Páginas institucionais:** selo e assinatura acima do título.
- **Ícones:** Lucide, traço 2px, sempre na cor do texto ou em `hope`.

## Tom de voz
Humano e direto, sem dramatizar. Chamadas aprovadas (em `brand.messages`):
- "Toda ajuda faz a diferença."
- "Uma pequena contribuição pode transformar uma vida."
- "Encontre uma causa para apoiar."
- "Crie sua campanha e conte sua história."
- "Juntos, podemos fazer mais."

Nunca use números inventados, urgência falsa ou promessas que a plataforma não pode cumprir. Os indicadores de impacto só aparecem com dados reais do livro financeiro.

## Regerar os arquivos do logotipo
Os SVGs foram gerados a partir da fonte e da geometria do selo, com o nome convertido em curvas (não dependem da fonte instalada). Para alterar cores ou medidas, edite `scripts/gerar-logo.py` e rode:

```bash
pip install fonttools brotli
python scripts/gerar-logo.py src/app/fonts/PlusJakartaSans-latin-var.woff2 public/brand
```
