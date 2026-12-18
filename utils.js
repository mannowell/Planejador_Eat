/* Utilitários puros do Planejador Alimentar.
   Sem DOM, sem rede e sem dados inventados: só validação, parsing do texto
   que o utilizador cola/lê por OCR e contas sobre os dados dele.
   Carregado no browser como window.PlanejadorUtils e testado em Node. */
(function (global) {
    'use strict';

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function isSafeHttpUrl(value) {
        try {
            const url = new URL(String(value));
            return url.protocol === 'https:' || url.protocol === 'http:';
        } catch {
            return false;
        }
    }

    function finiteNonNegative(value, fallback = 0) {
        const n = Number(value);
        return Number.isFinite(n) && n >= 0 ? n : fallback;
    }

    function cleanText(value, maxLength = 120) {
        return String(value ?? '').trim().slice(0, maxLength);
    }

    /* Extrai pares nome/preço de linhas de nota fiscal coladas ou lidas por
       OCR (ex.: "ARROZ 1KG € 2,49"). Linhas sem preço com 2 casas decimais
       são ignoradas; nada é inventado. */
    function parseReceiptText(text) {
        const items = [];
        for (const rawLine of String(text ?? '').split('\n')) {
            const line = rawLine.trim();
            if (line.length <= 3) continue;
            const match = line.match(/^(.*?)\s*[€$]?\s*(\d+[.,]\d{2})\s*$/);
            if (!match) continue;
            const name = match[1].trim().replace(/^[.*\- ]+/, '').slice(0, 60);
            const price = Number(match[2].replace(',', '.'));
            if (name.length > 2 && Number.isFinite(price) && price > 0) {
                items.push({ name, price });
            }
        }
        return items;
    }

    function shoppingTotals(list) {
        const items = Array.isArray(list) ? list : [];
        let total = 0;
        let checkedTotal = 0;
        let unpriced = 0;
        for (const item of items) {
            const price = finiteNonNegative(item?.price, 0);
            total += price;
            if (item?.checked) checkedTotal += price;
            if (price === 0) unpriced += 1;
        }
        return { total, checkedTotal, unpriced, count: items.length };
    }

    function expenseSummary(expenses, now = new Date()) {
        const list = (Array.isArray(expenses) ? expenses : [])
            .filter((e) => e && Number.isFinite(Number(e.amount)) && !Number.isNaN(Date.parse(e.date)));
        const day = 24 * 60 * 60 * 1000;
        const sumSince = (days) => list
            .filter((e) => now - new Date(e.date) <= days * day && new Date(e.date) <= now)
            .reduce((sum, e) => sum + Number(e.amount), 0);
        return {
            weekTotal: sumSince(7),
            monthTotal: sumSince(30),
            average: list.length ? list.reduce((s, e) => s + Number(e.amount), 0) / list.length : 0,
            maxAmount: list.length ? Math.max(...list.map((e) => Number(e.amount))) : 0,
            count: list.length,
        };
    }

    /* Links de pesquisa oficiais para o utilizador conferir o preço atual
       na loja. A app não faz scraping nem promete preços/promoções. */
    function supermarketSearchUrls(productName) {
        const q = encodeURIComponent(cleanText(productName, 80));
        return [
            { store: 'Continente', url: `https://www.continente.pt/pt/pesquisa/?q=${q}` },
            { store: 'Auchan', url: `https://www.auchan.pt/pt/pesquisa?q=${q}` },
        ];
    }

    const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

    function sanitizeShoppingItem(item, index) {
        if (!item || typeof item !== 'object') return null;
        const name = cleanText(item.name, 120);
        if (!name) return null;
        const quantity = Number(item.quantity);
        return {
            id: Number.isInteger(item.id) && item.id > 0 ? item.id : index + 1,
            name,
            quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
            unit: cleanText(item.unit, 20) || 'un',
            category: cleanText(item.category, 40) || 'Outros',
            price: finiteNonNegative(item.price, 0),
            checked: Boolean(item.checked),
        };
    }

    /* Valida dados vindos do localStorage ou de um ficheiro importado.
       Devolve null se a estrutura não for reconhecível; campos inválidos
       caem para valores seguros em vez de rebentar a app. Nunca inclui
       chaves de API (vivem fora de appData) nem promoções (sem fonte). */
    function sanitizeAppData(parsed) {
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
        const data = parsed.appData && typeof parsed.appData === 'object' ? parsed.appData : parsed;

        const mealPlan = {};
        if (data.mealPlan && typeof data.mealPlan === 'object') {
            for (const day of DAYS) {
                const meals = Array.isArray(data.mealPlan[day]) ? data.mealPlan[day] : [];
                mealPlan[day] = meals
                    .filter((m) => m && typeof m === 'object' && cleanText(m.meal))
                    .slice(0, 10)
                    .map((m) => ({
                        time: cleanText(m.time, 40) || 'Refeição',
                        meal: cleanText(m.meal, 200),
                        ...(m.recipeId ? { recipeId: cleanText(m.recipeId, 40) } : {}),
                    }));
            }
        }

        const people = Number(data.peopleCount);
        const settings = data.settings && typeof data.settings === 'object' ? data.settings : {};
        const notifications = settings.notifications && typeof settings.notifications === 'object'
            ? settings.notifications : {};

        return {
            peopleCount: Number.isInteger(people) && people >= 1 && people <= 10 ? people : 2,
            weeklyBudget: finiteNonNegative(data.weeklyBudget, 250),
            monthlyBudget: finiteNonNegative(data.monthlyBudget, 1000),
            mealPlan,
            shoppingList: (Array.isArray(data.shoppingList) ? data.shoppingList : [])
                .map(sanitizeShoppingItem).filter(Boolean).slice(0, 500),
            expenses: (Array.isArray(data.expenses) ? data.expenses : [])
                .filter((e) => e && typeof e === 'object' && cleanText(e.store)
                    && Number.isFinite(Number(e.amount)) && Number(e.amount) >= 0
                    && !Number.isNaN(Date.parse(e.date)))
                .slice(0, 500)
                .map((e, i) => ({
                    id: Number.isInteger(e.id) && e.id > 0 ? e.id : i + 1,
                    date: String(e.date).slice(0, 10),
                    store: cleanText(e.store, 120),
                    amount: Number(e.amount),
                    items: Number.isInteger(e.items) && e.items >= 0 ? e.items : 0,
                })),
            recipes: Array.isArray(data.recipes) ? data.recipes.slice(0, 50) : [],
            inventory: (Array.isArray(data.inventory) ? data.inventory : [])
                .filter((i) => i && typeof i === 'object' && cleanText(i.name))
                .slice(0, 500)
                .map((i, index) => ({
                    id: Number.isInteger(i.id) && i.id > 0 ? i.id : index + 1,
                    name: cleanText(i.name, 120),
                    quantity: Number.isFinite(Number(i.quantity)) && Number(i.quantity) > 0 ? Number(i.quantity) : 1,
                    unit: cleanText(i.unit, 20) || 'un',
                    category: cleanText(i.category, 40) || 'Outros',
                    addedDate: !Number.isNaN(Date.parse(i.addedDate)) ? String(i.addedDate) : new Date(0).toISOString(),
                })),
            preferences: {
                vegetarian: Boolean(data.preferences?.vegetarian),
            },
            settings: {
                userName: cleanText(settings.userName, 80) || 'Família',
                unitPreference: ['g', 'kg', 'ml', 'L'].includes(settings.unitPreference)
                    ? settings.unitPreference : 'g',
                currency: settings.currency === 'BRL' ? 'BRL' : 'EUR',
                notifications: {
                    shopping: notifications.shopping !== false,
                    recipes: Boolean(notifications.recipes),
                },
            },
        };
    }

    const api = {
        escapeHtml, isSafeHttpUrl, finiteNonNegative, cleanText,
        parseReceiptText, shoppingTotals, expenseSummary,
        supermarketSearchUrls, sanitizeAppData, DAYS,
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    global.PlanejadorUtils = api;
})(typeof window !== 'undefined' ? window : globalThis);
