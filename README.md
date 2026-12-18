# Planejador Alimentar — Cardápio & Compras

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

App web + PWA instalável (HTML/CSS/JS, sem build nem servidor) para planear
o cardápio da semana, montar a lista de compras, registar despesas e
pesquisar receitas. **Os dados ficam só neste aparelho** (`localStorage`):
sem conta, sem servidor, sem sincronização entre telemóveis.

## O que faz (e o que não faz)

- **Cardápio semanal** editável dia a dia; geração automática a partir de
  receitas reais da [TheMealDB](https://www.themealdb.com/api.php)
  (gratuita, sem chave, receitas em inglês traduzidas quando possível via
  MyMemory — a tradução pode falhar e o original fica). O pequeno-almoço
  gerado é uma sugestão fixa editável. Se a API falhar, o cardápio anterior
  é mantido.
- **Lista de compras** manual ou gerada dos ingredientes das receitas do
  cardápio. Na lista gerada, a quantidade é o nº de receitas onde o
  ingrediente aparece (não é peso/medida) e **o preço fica por preencher**:
  a app não tem base de preços de supermercado, não inventa preços,
  promoções nem "economias". O botão de pesquisa de cada item abre a loja
  oficial (Continente/Auchan) para conferir o preço atual.
- **Despesas** registadas por si, com totais de 7/30 dias, média, maior
  despesa e gráficos (Chart.js) dos seus dados.
- **Nota fiscal**: câmara ou imagem com OCR no aparelho (Tesseract.js,
  português) ou texto colado. O OCR erra — confira os itens antes de
  confiar nos valores.
- **Inventário** da casa, alimentado ao marcar itens como comprados.
- **Receitas**: pesquisa na TheMealDB; a [Spoonacular](https://spoonacular.com/food-api)
  é opcional e só é consultada se guardar **a sua** chave nas
  Configurações (fica só neste aparelho e nunca entra na exportação).
- **Exportar/importar JSON** dos seus dados (cópia de segurança).
- Começa **vazia**: sem dados de exemplo disfarçados de reais.

Limites assumidos: sem sincronização, sem preços/promoções de lojas, sem
valores nutricionais, tradução automática imperfeita, OCR imperfeito.

## Como usar

Abra `index.html` num navegador, ou sirva a pasta:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

Publicado (HTTPS), é instalável como app: no telemóvel, menu do navegador
→ **Adicionar ao ecrã principal**. Offline, abre o que já foi visitado;
receitas e tradução precisam de rede.

## Testes

```bash
node --test tests/utils.test.mjs
```

Testam os utilitários puros (`utils.js`): escape de HTML, parsing de nota
fiscal, totais da lista/despesas, links das lojas e validação dos dados
guardados/importados.

## Estrutura

```
index.html            página e secções
styles.css            estilos
app.js                lógica da app
utils.js              utilitários puros testáveis (sem DOM/rede)
pwa.js / sw.js        registo e service worker (app shell offline)
manifest.webmanifest  manifesto PWA
scripts/generate-icons.py  ícones gerados por código (build)
tests/                testes node:test
API_GUIDE.md          APIs usadas e limites reais
vercel.json           publicação estática gratuita (gera ícones no build)
```

## Segurança

- Nenhuma chave de API no código. (Uma chave Spoonacular esteve hardcoded
  numa versão antiga e está no histórico do Git: deve ser rodada/revogada
  pelo dono; apagar do ficheiro atual não a tira do histórico.)
- Texto do utilizador e das APIs é escapado antes de ir para o HTML;
  URLs de imagens/links só http(s).
- Dados importados/guardados são validados campo a campo.

## Autor e licença

**Wellison Oliveira** ([@mannowell](https://github.com/mannowell)) ·
Licença [MIT](LICENSE).
