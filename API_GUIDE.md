# Guia de APIs — Planejador Alimentar

Só as APIs que o código realmente chama, com os limites reais. Sem
scraping de supermercados, sem proxy público, sem chaves no código.

## 1. TheMealDB (receitas) — implementada

- Base: `https://www.themealdb.com/api/json/v1/1` — gratuita, sem chave.
- Endpoints usados: `search.php?s=`, `filter.php?c=`, `lookup.php?i=`,
  `random.php`.
- Receitas em inglês. Documentação: https://www.themealdb.com/api.php

## 2. MyMemory (tradução) — implementada, best-effort

- `https://api.mymemory.translated.net/get?q=...&langpair=en|pt`
- Gratuita com quotas; textos longos (>450 caracteres) não são traduzidos
  e respostas de erro/quota são descartadas, mantendo o original.

## 3. Spoonacular (receitas) — opcional, chave do utilizador

- Só é consultada se o utilizador guardar a **sua** chave nas
  Configurações da app. A chave fica no `localStorage` do aparelho,
  fora dos dados exportados.
- Endpoints usados: `recipes/complexSearch`, `recipes/random`,
  `recipes/{id}/information`.
- ⚠️ Uma chave Spoonacular esteve hardcoded numa versão antiga deste
  repositório e permanece no histórico do Git. Deve ser rodada/revogada
  no painel da Spoonacular; removê-la do código atual não basta.

## 4. Câmara + OCR — no aparelho

- `navigator.mediaDevices.getUserMedia` (exige HTTPS ou localhost).
- OCR com [Tesseract.js](https://tesseract.projectnaptha.com/) (`por`),
  carregado por CDN. A precisão depende da foto; os itens extraídos
  devem ser conferidos.

## 5. Preços de supermercado — não implementado (de propósito)

Não há fonte de preços/promoções ligada. Versões antigas traziam uma
"tabela de preços" inventada e scraping via proxy público; foi removido
por ser enganador e frágil. A app apenas abre a pesquisa oficial da loja
(Continente/Auchan) para o utilizador conferir o preço atual.

## 6. Persistência

`localStorage`, chave `planejadorAlimentar` (dados) e
`planejadorSpoonacularKey` (chave opcional). Sem servidor nem
sincronização. Exportação/importação JSON validada em `utils.js`.
