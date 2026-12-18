// ============================================
// PLANEJADOR ALIMENTAR - APLICAÇÃO PRINCIPAL
// ============================================

// Funções utilitárias (definidas primeiro para uso em appData)
function getCurrentWeek() {
    return getWeekNumber(new Date());
}

function formatCurrency(value) {
    // Verificar se appData já foi inicializado
    const currency = (typeof appData !== 'undefined' && appData?.settings?.currency) ? appData.settings.currency : 'EUR';
    if (currency === 'EUR') {
        return `€ ${Number(value || 0).toFixed(2)}`;
    }
    return `R$ ${Number(value || 0).toFixed(2)}`;
}

const escapeHTML = window.PlanejadorUtils.escapeHtml;

// Dados da aplicação
const appData = {
    peopleCount: 2,
    weeklyBudget: 250,
    monthlyBudget: 1000,
    currentWeek: getCurrentWeek(),
    mealPlan: {},
    shoppingList: [],
    expenses: [],
    recipes: [],
    inventory: [], // Inventário da casa
    preferences: {
        vegetarian: false
    },
    settings: {
        userName: "Família de 2 Pessoas",
        unitPreference: "g",
        currency: "EUR", // Euro como padrão
        notifications: {
            shopping: true,
            recipes: false
        }
    }
};

// Variáveis globais
let categoryChart = null;
let trendChart = null;
let videoStream = null;
let currentRecipeSearch = '';
let editingMealIndex = null;
let editingMealDay = null;

// API Configuration
const MEAL_DB_API = 'https://www.themealdb.com/api/json/v1/1';
// Sem chave no código: a Spoonacular é opcional e usa a chave que o
// utilizador guardar nas Configurações (só neste aparelho, fora da exportação).
// A chave que esteve neste ficheiro deve ser rodada/revogada pelo dono.
const SPOONACULAR_KEY_STORAGE = 'planejadorSpoonacularKey';
function getSpoonacularKey() {
    try { return localStorage.getItem(SPOONACULAR_KEY_STORAGE) || ''; } catch { return ''; }
}
async function fetchJson(url, timeoutMs = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } finally {
        clearTimeout(timer);
    }
}
const SPOONACULAR_API = 'https://api.spoonacular.com';
const TRANSLATE_API = 'https://api.mymemory.translated.net/get';

const SUPERMARKETS = {
    CONTINENTE: {
        name: 'Continente',
        searchUrl: 'https://www.continente.pt/pt/pesquisa/?q='
    },
    AUCHAN: {
        name: 'Auchan',
        searchUrl: 'https://www.auchan.pt/pt/pesquisa?q='
    }
};

// Dicionário de tradução comum para termos de comida
const foodTranslationDict = {
    'frango': 'chicken',
    'carne': 'beef',
    'peixe': 'fish',
    'porco': 'pork',
    'arroz': 'rice',
    'feijão': 'beans',
    'batata': 'potato',
    'tomate': 'tomato',
    'cebola': 'onion',
    'alho': 'garlic',
    'pão': 'bread',
    'queijo': 'cheese',
    'leite': 'milk',
    'ovo': 'egg',
    'ovos': 'eggs',
    'salada': 'salad',
    'sopa': 'soup',
    'macarrão': 'pasta',
    'massa': 'pasta',
    'pizza': 'pizza',
    'bolo': 'cake',
    'sobremesa': 'dessert',
    'vegetariano': 'vegetarian',
    'vegano': 'vegan',
    'doce': 'sweet',
    'salgado': 'savory',
    'picante': 'spicy'
};

// ============================================
// INICIALIZAÇÃO
// ============================================

document.addEventListener('DOMContentLoaded', function() {
    loadDataFromStorage();
    setupEventListeners();
    updateUI();
    updateCurrentWeek();
    updateInventory();
    displayPromotions();
});

// ============================================
// LOCALSTORAGE - PERSISTÊNCIA DE DADOS
// ============================================

function saveDataToStorage() {
    try {
        localStorage.setItem('planejadorAlimentar', JSON.stringify(appData));
        // Não mostrar toast a cada salvamento automático
    } catch (error) {
        console.error('Erro ao salvar dados:', error);
        showToast('Erro ao salvar dados', 'error');
    }
}

function saveDataToStorageWithToast() {
    try {
        localStorage.setItem('planejadorAlimentar', JSON.stringify(appData));
        showToast('Dados salvos com sucesso!', 'success');
    } catch (error) {
        console.error('Erro ao salvar dados:', error);
        showToast('Erro ao salvar dados', 'error');
    }
}

function loadDataFromStorage() {
    try {
        const saved = localStorage.getItem('planejadorAlimentar');
        if (!saved) return; // primeira utilização: começa vazio, sem dados de exemplo
        const clean = window.PlanejadorUtils.sanitizeAppData(JSON.parse(saved));
        if (clean) {
            Object.assign(appData, clean);
        } else {
            console.error('Dados guardados em formato não reconhecido; a começar vazio.');
        }
    } catch (error) {
        console.error('Erro ao carregar dados (a começar vazio):', error);
    }
}

function clearAllData() {
    if (confirm("Tem certeza que deseja excluir TODOS os dados? Esta ação não pode ser desfeita.")) {
        localStorage.removeItem('planejadorAlimentar');
        localStorage.removeItem(SPOONACULAR_KEY_STORAGE);
        location.reload();
    }
}

// ============================================================
// EVENT LISTENERS
// ============================================

function setupEventListeners() {
    // Navegação
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            const target = this.getAttribute('data-target');
            navigateToSection(target);
        });
    });

    // Contador de pessoas
    document.getElementById('increase-people').addEventListener('click', () => {
        if (appData.peopleCount < 10) {
            appData.peopleCount++;
            updatePeopleCount();
            updateShoppingListForPeople();
            saveDataToStorage();
        }
    });

    document.getElementById('decrease-people').addEventListener('click', () => {
        if (appData.peopleCount > 1) {
            appData.peopleCount--;
            updatePeopleCount();
            updateShoppingListForPeople();
            saveDataToStorage();
        }
    });

    // Botão ajustar para pessoas
    document.getElementById('adjust-for-people').addEventListener('click', () => {
        const newCount = prompt("Para quantas pessoas deseja ajustar?", appData.peopleCount);
        if (newCount && !isNaN(newCount) && newCount >= 1 && newCount <= 10) {
            appData.peopleCount = parseInt(newCount);
            updatePeopleCount();
            updateShoppingListForPeople();
            saveDataToStorage();
        }
    });

    // Botões de ação rápida
    document.getElementById('generate-meal-plan').addEventListener('click', async () => {
        await generateMealPlan();
    });
    document.getElementById('generate-shopping-list').addEventListener('click', async () => {
        await generateShoppingList();
    });
    document.getElementById('export-data').addEventListener('click', exportData);

    // Modal da câmera
    document.getElementById('open-camera').addEventListener('click', () => {
        document.getElementById('camera-modal').classList.add('active');
    });

    document.querySelectorAll('.close-modal').forEach(btn => {
        btn.addEventListener('click', () => {
            closeAllModals();
        });
    });

    document.getElementById('cancel-scan').addEventListener('click', () => {
        stopCamera();
        closeAllModals();
    });

    // Câmera
    document.getElementById('start-camera').addEventListener('click', startCamera);
    document.getElementById('capture-photo').addEventListener('click', capturePhoto);

    // Simular escaneamento
    document.getElementById('simulate-scan').addEventListener('click', simulateReceiptScan);

    // Adicionar item manualmente
    document.getElementById('add-manual-item').addEventListener('click', () => {
        document.getElementById('item-modal').classList.add('active');
    });

    document.getElementById('save-item').addEventListener('click', addManualItem);
    document.getElementById('cancel-item').addEventListener('click', () => {
        document.getElementById('item-modal').classList.remove('active');
    });

    // Limpar lista
    document.getElementById('clear-list').addEventListener('click', () => {
        if (confirm("Tem certeza que deseja limpar toda a lista de compras?")) {
            appData.shoppingList = [];
            updateShoppingList();
            saveDataToStorage();
        }
    });

    // Adicionar despesa
    document.getElementById('add-expense').addEventListener('click', addExpense);
    
    // Inventário
    document.getElementById('add-inventory-item')?.addEventListener('click', () => {
        const name = prompt("Nome do item:");
        if (!name) return;
        
        const quantity = prompt("Quantidade:", "1");
        if (!quantity || isNaN(quantity) || parseFloat(quantity) <= 0) return;
        
        const unit = prompt("Unidade (kg, g, L, ml, un):", "un");
        if (!unit) return;
        
        const category = prompt("Categoria:", "Mercado");
        
        const newId = appData.inventory.length > 0 
            ? Math.max(...appData.inventory.map(i => i.id)) + 1 
            : 1;
        
        appData.inventory.push({
            id: newId,
            name: name,
            quantity: parseFloat(quantity),
            unit: unit,
            category: category || "Mercado",
            addedDate: new Date().toISOString()
        });
        
        updateInventory();
        saveDataToStorage();
        showToast('Item adicionado ao inventário!', 'success');
    });
    
    document.getElementById('refresh-inventory')?.addEventListener('click', () => {
        updateInventory();
        showToast('Inventário atualizado!', 'success');
    });
    
    // Preços: sem fonte ligada, só ajuda/links oficiais
    document.getElementById('refresh-promotions')?.addEventListener('click', displayPromotions);

    // Preferência vegetariana (usada na geração do cardápio)
    document.getElementById('pref-vegetarian')?.addEventListener('change', (e) => {
        appData.preferences.vegetarian = e.target.checked;
        saveDataToStorage();
    });

    // Importar dados exportados (validado antes de substituir)
    document.getElementById('import-data')?.addEventListener('change', importData);
    
    // Edição de cardápio
    document.getElementById('edit-meal-plan')?.addEventListener('click', () => {
        showToast('Clique em "Editar" ao lado de cada refeição para modificá-la', 'success');
    });
    
    document.getElementById('new-meal-plan')?.addEventListener('click', async () => {
        if (confirm("Deseja criar um novo cardápio? O cardápio atual será substituído.")) {
            await generateMealPlan();
        }
    });

    // Receitas
    document.getElementById('search-recipes').addEventListener('click', () => {
        searchRecipesOnline();
    });
    document.getElementById('apply-filters').addEventListener('click', () => {
        searchRecipesOnline();
    });
    document.getElementById('recipe-search').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            searchRecipesOnline();
        }
    });

    // Configurações
    document.getElementById('save-settings').addEventListener('click', saveSettings);
    document.getElementById('reset-settings').addEventListener('click', resetSettings);
    document.getElementById('clear-all-data').addEventListener('click', clearAllData);

    // Orçamento semanal
    document.getElementById('weekly-budget').addEventListener('change', (e) => {
        const value = parseFloat(e.target.value);
        appData.weeklyBudget = Number.isFinite(value) && value >= 0 ? value : appData.weeklyBudget;
        e.target.value = appData.weeklyBudget;
        saveDataToStorage();
        updateDashboard();
    });

    // Upload de nota fiscal para OCR
    document.getElementById('receipt-upload')?.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        showToast('Processando imagem com OCR...', 'success');
        try {
            if (typeof Tesseract === 'undefined') {
                showToast('OCR indisponível (biblioteca não carregou). Cole o texto da nota manualmente.', 'error');
                return;
            }
            const result = await Tesseract.recognize(file, 'por');
            const text = result.data.text;
            if (text && text.trim()) {
                processReceiptText(text);
                showToast('OCR concluído!', 'success');
            } else {
                showToast('Não foi possível ler a imagem.', 'error');
            }
        } catch (error) {
            console.error('Erro no OCR:', error);
            showToast('Erro ao processar imagem.', 'error');
        }
    });

    // Imprimir lista
    document.getElementById('print-list').addEventListener('click', printShoppingList);
    
}

// Total da lista: soma dos preços que o utilizador escreveu (0 = por preencher).
// Sem base de preços de supermercado, não há "economia possível" calculada.
function updateShoppingTotal() {
    const { total, unpriced } = window.PlanejadorUtils.shoppingTotals(appData.shoppingList);
    const shoppingTotal = document.getElementById('shopping-total');
    if (shoppingTotal) {
        shoppingTotal.textContent = formatCurrency(total)
            + (unpriced > 0 ? ` (${unpriced} item(ns) sem preço)` : '');
    }
}

// ============================================
// NAVEGAÇÃO
// ============================================

function navigateToSection(target) {
    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    document.querySelector(`[data-target="${target}"]`).classList.add('active');
    
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById(target).classList.add('active');

    // Atualizar gráficos quando abrir seção de despesas
    if (target === 'expenses') {
        setTimeout(() => {
            updateCharts();
        }, 100);
    }
    
    // Atualizar inventário quando abrir seção
    if (target === 'inventory') {
        updateInventory();
    }
    
    // Atualizar promoções quando abrir seção de compras
    if (target === 'shopping') {
        displayPromotions();
    }
}

// ============================================
// ATUALIZAÇÃO DA INTERFACE
// ============================================

function updateUI() {
    updatePeopleCount();
    updateMealPlan();
    updateShoppingList();
    updateExpenses();
    updateRecipes();
    updateDashboard();
    updateSettingsUI();
}

function updatePeopleCount() {
    document.getElementById('people-count').textContent = appData.peopleCount;
    document.getElementById('meal-people-count').textContent = appData.peopleCount;
    document.querySelector('.user-avatar').textContent = appData.peopleCount + 'P';
    document.querySelector('.user-info h3').textContent = 'Para ' + appData.peopleCount + ' Pessoa' + (appData.peopleCount > 1 ? 's' : '');
}

function updateCurrentWeek() {
    const week = getCurrentWeek();
    const year = new Date().getFullYear();
    document.getElementById('current-week').textContent = `Semana ${week}/${year}`;
}

function updateMealPlan() {
    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    const dayNames = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
    
    // Dashboard preview
    const mealPlanGrid = document.getElementById('dashboard-meal-plan');
    if (mealPlanGrid) {
        mealPlanGrid.innerHTML = '';
        
        for (let i = 0; i < 3; i++) {
            mealPlanGrid.appendChild(createDayCard(days[i], dayNames[i]));
        }
    }
    
    // Cardápio completo
    const fullMealPlan = document.getElementById('full-meal-plan');
    if (fullMealPlan) {
        fullMealPlan.innerHTML = '';
        
        days.forEach((day, index) => {
            fullMealPlan.appendChild(createDayCard(day, dayNames[index]));
        });
    }
}

function createDayCard(day, dayName) {
    const dayCard = document.createElement('div');
    dayCard.className = 'day-card';
    
    let mealsHTML = '';
    (appData.mealPlan[day] || []).forEach((meal, index) => {
        mealsHTML += `
            <div class="meal-item">
                <span class="meal-time">${escapeHTML(meal.time)}:</span>
                <span class="meal-name">${escapeHTML(meal.meal)}</span>
                <div class="item-actions" style="margin-left: 10px;">
                    <button onclick="editMeal('${day}', ${index})" style="background: none; border: none; color: var(--primary-color); cursor: pointer; padding: 5px;">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button onclick="deleteMeal('${day}', ${index})" style="background: none; border: none; color: var(--danger-color); cursor: pointer; padding: 5px;">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    });
    
    dayCard.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <h4>${dayName} <small>${appData.peopleCount}p</small></h4>
            <button onclick="addMealToDay('${day}')" class="btn btn-outline" style="padding: 5px 10px; font-size: 0.8rem;">
                <i class="fas fa-plus"></i> Adicionar
            </button>
        </div>
        ${mealsHTML || '<p style="color: var(--text-light); font-size: 0.9rem;">Sem refeições planeadas.</p>'}
    `;
    
    return dayCard;
}

function updateShoppingList() {
    // Dashboard preview
    const shoppingList = document.getElementById('dashboard-shopping-list');
    if (shoppingList) {
        shoppingList.innerHTML = '';
        
        const previewItems = appData.shoppingList.slice(0, 5);
        previewItems.forEach(item => {
            shoppingList.appendChild(createShoppingItem(item, true));
        });
    }
    
    // Lista completa
    const fullList = document.getElementById('full-shopping-list');
    if (fullList) {
        fullList.innerHTML = '';
        
        if (appData.shoppingList.length === 0) {
            fullList.innerHTML = '<p style="text-align: center; color: var(--text-light); padding: 20px;">Lista vazia. Adicione itens ou gere a partir do cardápio.</p>';
        }
        appData.shoppingList.forEach(item => {
            fullList.appendChild(createShoppingItem(item, false));
        });
    }
    
    // Organização por loja
    updateShoppingByStore();
    
    // Atualizar total
    updateShoppingTotal();
    
    // Atualizar contador de itens no header
    const statItems = document.getElementById('stat-items');
    if (statItems) {
        statItems.textContent = appData.shoppingList.length;
    }
}

function createShoppingItem(item, isPreview) {
    const li = document.createElement('li');
    li.className = 'shopping-item' + (item.checked ? ' checked' : '');
    
    
    const actionsHTML = isPreview ? '' : `
        <div class="item-actions">
            <button class="compare-price" title="Ver preço nas lojas (Continente/Auchan)">
                <i class="fas fa-search-dollar"></i>
            </button>
            <button class="edit-item" data-id="${item.id}">
                <i class="fas fa-edit"></i>
            </button>
            <button class="delete-item" data-id="${item.id}">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `;
    
    li.innerHTML = `
        <input type="checkbox" class="item-checkbox" ${item.checked ? 'checked' : ''} data-id="${item.id}">
        <div class="item-info" style="flex: 1;">
            <div class="item-name" style="display: flex; align-items: center; gap: 8px;">
                ${escapeHTML(item.name)}
            </div>
            <div class="item-details">
                <span>${escapeHTML(item.quantity)} ${escapeHTML(item.unit)}</span>
                ${!isPreview ? `<span>Categoria: ${escapeHTML(item.category)}</span>` : ''}
                <span>${item.price > 0 ? formatCurrency(item.price) : 'preço por preencher'}</span>
            </div>
        </div>
        ${actionsHTML}
    `;
    
    // Event listeners
    li.querySelector('.item-checkbox').addEventListener('change', function() {
        const itemId = parseInt(this.getAttribute('data-id'));
        const item = appData.shoppingList.find(i => i.id === itemId);
        if (item) {
            item.checked = this.checked;
            
            // Se marcado como comprado, adicionar ao inventário
            if (this.checked) {
                addToInventory(item);
            }
            
            updateShoppingList();
            updateShoppingTotal();
            saveDataToStorage();
        }
    });
    
    if (!isPreview) {
        li.querySelector('.edit-item').addEventListener('click', () => {
            editShoppingItem(item.id);
        });
        
        li.querySelector('.delete-item').addEventListener('click', () => {
            deleteShoppingItem(item.id);
        });

        li.querySelector('.compare-price').addEventListener('click', () => {
            showStoreSearchLinks(item.name);
        });
    }
    
    return li;
}

function updateShoppingByStore() {
    const container = document.getElementById('shopping-by-store');
    if (!container) return;
    
    const categories = ['Mercado', 'Hortifruti', 'Açougue', 'Padaria', 'Laticínios', 'Limpeza', 'Outros'];
    container.innerHTML = '';
    
    categories.forEach(category => {
        const items = appData.shoppingList.filter(item => item.category === category);
        if (items.length > 0) {
            const div = document.createElement('div');
            div.innerHTML = `
                <h4 style="margin-bottom: 15px; color: var(--primary-dark);">${escapeHTML(category)}</h4>
                <ul class="shopping-list">
                    ${items.map(item => `
                        <li class="shopping-item ${item.checked ? 'checked' : ''}">
                            <input type="checkbox" class="item-checkbox" ${item.checked ? 'checked' : ''} data-id="${item.id}">
                            <div class="item-info">
                                <div class="item-name">${escapeHTML(item.name)}</div>
                                <div class="item-details">
                                    <span>${escapeHTML(item.quantity)} ${escapeHTML(item.unit)}</span>
                                    <span>${item.price > 0 ? formatCurrency(item.price) : 'sem preço'}</span>
                                </div>
                            </div>
                        </li>
                    `).join('')}
                </ul>
            `;
            
            // Adicionar event listeners aos checkboxes
            div.querySelectorAll('.item-checkbox').forEach(checkbox => {
                checkbox.addEventListener('change', function() {
                    const itemId = parseInt(this.getAttribute('data-id'));
                    const item = appData.shoppingList.find(i => i.id === itemId);
                    if (item) {
                        item.checked = this.checked;
                        updateShoppingList();
                        updateShoppingTotal();
                        saveDataToStorage();
                    }
                });
            });
            
            container.appendChild(div);
        }
    });
}

function updateExpenses() {
    const expenseList = document.getElementById('expense-history');
    if (!expenseList) return;
    
    expenseList.innerHTML = '';
    
    if (appData.expenses.length === 0) {
        expenseList.innerHTML = '<p style="text-align: center; color: var(--text-light); padding: 20px;">Nenhuma despesa registrada ainda.</p>';
    } else {
        appData.expenses.forEach(expense => {
            const div = document.createElement('div');
            div.className = 'expense-item';
            
            const date = new Date(expense.date);
            const formattedDate = date.toLocaleDateString('pt-BR');
            
            div.innerHTML = `
                <div>
                    <div style="font-weight: 600;">${escapeHTML(expense.store)}</div>
                    <div class="expense-date">${formattedDate} • ${escapeHTML(expense.items)} itens</div>
                </div>
                <div class="expense-amount">${formatCurrency(expense.amount)}</div>
            `;
            
            expenseList.appendChild(div);
        });
    }
    
    // Dashboard preview
    const dashboardExpenses = document.getElementById('dashboard-expenses');
    if (dashboardExpenses) {
        dashboardExpenses.innerHTML = '';
        const previewExpenses = appData.expenses.slice(0, 3);
        if (previewExpenses.length === 0) {
            dashboardExpenses.innerHTML = '<p style="text-align: center; color: var(--text-light); padding: 20px;">Nenhuma despesa registrada.</p>';
        } else {
            previewExpenses.forEach(expense => {
                const div = document.createElement('div');
                div.className = 'expense-item';
                const date = new Date(expense.date);
                div.innerHTML = `
                    <div>
                        <div style="font-weight: 600;">${escapeHTML(expense.store)}</div>
                        <div class="expense-date">${date.toLocaleDateString('pt-BR')}</div>
                    </div>
                    <div class="expense-amount">${formatCurrency(expense.amount)}</div>
                `;
                dashboardExpenses.appendChild(div);
            });
        }
    }
    
    updateExpenseSummary();
}

function updateExpenseSummary() {
    const s = window.PlanejadorUtils.expenseSummary(appData.expenses);
    document.getElementById('expense-week').textContent = formatCurrency(s.weekTotal);
    document.getElementById('expense-average').textContent = formatCurrency(s.average);
    document.getElementById('expense-monthly').textContent = formatCurrency(s.monthTotal);
    document.getElementById('expense-max').textContent = formatCurrency(s.maxAmount);
}

function updateRecipes() {
    // Dashboard
    const recipeGrid = document.getElementById('dashboard-recipes');
    if (recipeGrid) {
        recipeGrid.innerHTML = appData.recipes.length === 0
            ? '<p style="text-align: center; color: var(--text-light); padding: 20px;">Ainda sem receitas. Pesquise na aba Receitas.</p>'
            : '';
        
        const previewRecipes = appData.recipes.slice(0, 3);
        previewRecipes.forEach(recipe => {
            recipeGrid.appendChild(createRecipeCard(recipe));
        });
    }
}

function createRecipeCard(recipe) {
    const card = document.createElement('div');
    card.className = 'recipe-card';
    
    const rawImg = recipe.strMealThumb || recipe.image || '';
    const imgUrl = window.PlanejadorUtils.isSafeHttpUrl(rawImg) ? rawImg : '';
    
    card.innerHTML = `
        <div class="recipe-img" style="background-image: url('${escapeHTML(imgUrl)}');"></div>
        <div class="recipe-info">
            <div class="recipe-title">${escapeHTML(recipe.strMealTranslated || recipe.strMeal || recipe.title || recipe.name || 'Receita')}</div>
            <div class="recipe-meta">
                <span>${escapeHTML(recipe.category || recipe.strCategory || 'Geral')}</span>
            </div>
            <button class="btn btn-outline" style="margin-top: 10px; width: 100%; font-size: 0.9rem;" onclick="showRecipeDetails('${escapeHTML(String(recipe.idMeal || recipe.id || ''))}', '${escapeHTML(recipe.source || 'themealdb')}')">
                <i class="fas fa-eye"></i> Ver Detalhes
            </button>
        </div>
    `;
    
    return card;
}

function updateDashboard() {
    const totalWeekly = appData.shoppingList.reduce((sum, item) => sum + item.price, 0);
    const budget = appData.weeklyBudget;
    const savings = budget - totalWeekly;
    
    const statSavings = document.getElementById('stat-savings');
    if (statSavings) {
        statSavings.textContent = formatCurrency(savings);
    }
    
    const statBudget = document.getElementById('stat-budget');
    if (statBudget) {
        statBudget.textContent = formatCurrency(budget);
    }
    
    // Contar refeições planejadas
    let mealCount = 0;
    Object.values(appData.mealPlan).forEach(day => {
        if (Array.isArray(day)) {
            mealCount += day.length;
        }
    });
    
    const statMeals = document.getElementById('stat-meals');
    if (statMeals) {
        statMeals.textContent = mealCount;
    }
}

function updateSettingsUI() {
    document.getElementById('user-name').value = appData.settings.userName;
    document.getElementById('monthly-budget').value = appData.monthlyBudget;
    document.getElementById('settings-people').value = appData.peopleCount;
    document.getElementById('unit-preference').value = appData.settings.unitPreference;
    document.getElementById('notif-shopping').checked = appData.settings.notifications.shopping;
    document.getElementById('notif-recipes').checked = appData.settings.notifications.recipes;
    const pref = document.getElementById('pref-vegetarian');
    if (pref) pref.checked = Boolean(appData.preferences.vegetarian);
    const weekly = document.getElementById('weekly-budget');
    if (weekly) weekly.value = appData.weeklyBudget;
    const keyInput = document.getElementById('spoonacular-key');
    if (keyInput) keyInput.placeholder = getSpoonacularKey()
        ? 'Chave guardada neste aparelho (escreva outra para substituir)'
        : 'Opcional: a sua chave Spoonacular';
}

// ============================================
// FUNÇÕES DE CARDÁPIO
// ============================================

async function fetchRandomRecipeByCategory(category) {
    try {
        const data = await fetchJson(`${MEAL_DB_API}/filter.php?c=${encodeURIComponent(category)}`);
        if (data.meals && data.meals.length > 0) {
            const mealId = data.meals[Math.floor(Math.random() * data.meals.length)].idMeal;
            const detailData = await fetchJson(`${MEAL_DB_API}/lookup.php?i=${encodeURIComponent(mealId)}`);
            return detailData.meals?.[0] || null;
        }
    } catch (error) {
        console.error('Erro ao buscar receita:', error);
    }
    return null;
}

async function generateMealPlan() {
    showToast('A gerar cardápio a partir da TheMealDB (receitas em inglês, traduzidas quando possível)...', 'success');
    
    const budget = appData.weeklyBudget;
    const people = appData.peopleCount;
    const preferences = appData.preferences;
    
    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    const categories = ['Beef', 'Chicken', 'Seafood', 'Pork', 'Vegetarian', 'Pasta', 'Side'];
    
    // Mapear orçamento para categorias
    let lunchCategory = 'Chicken';
    let dinnerCategory = 'Vegetarian';
    
    if (preferences.vegetarian) {
        lunchCategory = 'Vegetarian';
        dinnerCategory = 'Vegetarian';
    } else if (budget / people > 150) {
        lunchCategory = 'Beef';
        dinnerCategory = 'Seafood';
    }
    
    const newPlan = {};
    let fetched = 0;
    for (const day of days) {
        newPlan[day] = [];

        // Sugestão fixa de pequeno-almoço (edite à vontade); almoço/jantar vêm da API
        newPlan[day].push({ time: "Café", meal: "Café com pão e frutas (sugestão)" });
        
        // Almoço
        const lunch = await fetchRandomRecipeByCategory(lunchCategory);
        if (lunch) {
            fetched += 1;
            newPlan[day].push({
                time: "Almoço", 
                meal: await translateText(lunch.strMeal, 'en', 'pt'),
                recipeId: lunch.idMeal,
                image: lunch.strMealThumb
            });
        }
        
        // Jantar
        const dinner = await fetchRandomRecipeByCategory(dinnerCategory);
        if (dinner) {
            fetched += 1;
            newPlan[day].push({
                time: "Jantar", 
                meal: await translateText(dinner.strMeal, 'en', 'pt'),
                recipeId: dinner.idMeal,
                image: dinner.strMealThumb
            });
        }
    }
    
    if (fetched === 0) {
        showToast('Não foi possível buscar receitas (sem rede ou API indisponível). Cardápio anterior mantido.', 'error');
        return;
    }
    appData.mealPlan = newPlan;
    updateMealPlan();
    saveDataToStorage();
    showToast(`Cardápio gerado com ${fetched} receitas da TheMealDB para ${people} pessoas.`, 'success');
}

async function generateShoppingList() {
    showToast('Analisando cardápio para gerar lista de compras...', 'success');
    
    const ingredientsMap = new Map();
    const recipeDetailsCache = new Map();
    
    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    
    for (const day of days) {
        const meals = appData.mealPlan[day] || [];
        for (const meal of meals) {
            if (meal.recipeId) {
                let recipe;
                if (recipeDetailsCache.has(meal.recipeId)) {
                    recipe = recipeDetailsCache.get(meal.recipeId);
                } else {
                    try {
                        const data = await fetchJson(`${MEAL_DB_API}/lookup.php?i=${encodeURIComponent(meal.recipeId)}`);
                        recipe = data.meals?.[0] || null;
                    } catch (e) {
                        console.error('Erro ao buscar ingredientes:', e);
                        recipe = null;
                    }
                    recipeDetailsCache.set(meal.recipeId, recipe);
                }
                
                if (recipe) {
                    // Extrair ingredientes (TheMealDB tem strIngredient1 até strIngredient20)
                    for (let i = 1; i <= 20; i++) {
                        const ing = recipe[`strIngredient${i}`];
                        const measure = recipe[`strMeasure${i}`];
                        
                        if (ing && ing.trim()) {
                            const translatedIng = await translateText(ing, 'en', 'pt');
                            const key = translatedIng.toLowerCase();
                            
                            if (ingredientsMap.has(key)) {
                                const existing = ingredientsMap.get(key);
                                existing.count++;
                                // Tentar somar medidas é complexo, então apenas contamos recorrências por enquanto
                            } else {
                                ingredientsMap.set(key, {
                                    name: translatedIng,
                                    quantity: 1, // Base
                                    unit: "un",
                                    count: 1,
                                    category: "Mercado"
                                });
                            }
                        }
                    }
                }
            }
        }
    }
    
    if (ingredientsMap.size === 0) {
        showToast('Sem ingredientes para gerar a lista: planeie refeições com receitas da TheMealDB primeiro. Lista atual mantida.', 'error');
        return;
    }

    // Quantidade = nº de receitas onde o ingrediente aparece (não é peso/medida);
    // preço fica 0 = por preencher pelo utilizador. Nada é estimado pela app.
    appData.shoppingList = Array.from(ingredientsMap.values()).map((item, index) => ({
        id: index + 1,
        name: item.name,
        quantity: item.count,
        unit: item.unit,
        category: item.category,
        price: 0,
        checked: false
    }));

    updateShoppingList();
    saveDataToStorage();
    showToast(`Lista gerada: ${appData.shoppingList.length} ingredientes (quantidade = nº de receitas; preços por preencher).`, 'success');
}

function updateShoppingListForPeople() {
    const basePeople = 2;
    const multiplier = appData.peopleCount / basePeople;
    
    appData.shoppingList.forEach(item => {
        if (item.basePrice === undefined) {
            item.basePrice = item.price;
        }
        if (item.baseQuantity === undefined) {
            item.baseQuantity = item.quantity;
        }
        item.quantity = parseFloat((item.baseQuantity * multiplier).toFixed(2));
        item.price = parseFloat((item.basePrice * multiplier).toFixed(2));
    });
    
    updateShoppingList();
}

// ============================================
// FUNÇÕES DE COMPRAS
// ============================================

function addManualItem() {
    const name = document.getElementById('item-name').value.trim();
    const quantity = parseFloat(document.getElementById('item-quantity').value);
    const unit = document.getElementById('item-unit').value;
    const category = document.getElementById('item-category').value;
    const price = parseFloat(document.getElementById('item-price').value) || 0;
    
    if (!name || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(price) || price < 0) {
        showToast('Preencha nome, quantidade maior que zero e preço válido (0 = por preencher).', 'error');
        return;
    }
    
    const newId = appData.shoppingList.length > 0 
        ? Math.max(...appData.shoppingList.map(i => i.id)) + 1 
        : 1;
    
    const newItem = {
        id: newId,
        name: name,
        quantity: quantity,
        unit: unit,
        category: category,
        price: price,
        checked: false
    };
    
    appData.shoppingList.push(newItem);
    updateShoppingList();
    saveDataToStorage();
    
    // Limpar formulário
    document.getElementById('item-name').value = '';
    document.getElementById('item-quantity').value = '1';
    document.getElementById('item-price').value = '';
    
    // Fechar modal
    document.getElementById('item-modal').classList.remove('active');
    
    showToast('Item adicionado à lista!', 'success');
}

function editShoppingItem(id) {
    const item = appData.shoppingList.find(i => i.id === id);
    if (!item) return;
    
    const newName = prompt("Novo nome do item:", item.name);
    if (newName === null) return;
    
    const newQuantity = prompt("Nova quantidade:", item.quantity);
    if (newQuantity === null || isNaN(newQuantity) || parseFloat(newQuantity) <= 0) return;

    const newPrice = prompt("Novo preço estimado (€):", item.price);
    if (newPrice === null || isNaN(newPrice) || parseFloat(newPrice) < 0) return;

    item.name = newName.trim() || item.name;
    item.quantity = parseFloat(newQuantity);
    item.price = parseFloat(newPrice);
    
    updateShoppingList();
    saveDataToStorage();
    showToast('Item atualizado!', 'success');
}

function deleteShoppingItem(id) {
    if (confirm("Tem certeza que deseja remover este item da lista?")) {
        appData.shoppingList = appData.shoppingList.filter(item => item.id !== id);
        updateShoppingList();
        saveDataToStorage();
        showToast('Item removido!', 'success');
    }
}

function printShoppingList() {
    window.print();
}

// ============================================
// CÂMERA E ESCANEAMENTO
// ============================================

async function startCamera() {
    try {
        const video = document.getElementById('video');
        const placeholder = document.getElementById('camera-placeholder');
        const startBtn = document.getElementById('start-camera');
        const captureBtn = document.getElementById('capture-photo');
        
        if (!navigator.mediaDevices?.getUserMedia) {
            showToast('Câmera não suportada neste navegador/contexto (precisa de HTTPS). Carregue uma imagem ou cole o texto.', 'error');
            return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { 
                facingMode: 'environment' // Câmera traseira em dispositivos móveis
            } 
        });
        
        videoStream = stream;
        video.srcObject = stream;
        video.style.display = 'block';
        placeholder.style.display = 'none';
        startBtn.style.display = 'none';
        captureBtn.style.display = 'inline-flex';
        
        showToast('Câmera ativada!', 'success');
    } catch (error) {
        console.error('Erro ao acessar câmera:', error);
        showToast('Erro ao acessar câmera. Verifique as permissões.', 'error');
    }
}

async function capturePhoto() {
    const video = document.getElementById('video');
    const canvas = document.getElementById('canvas');
    const context = canvas.getContext('2d');
    
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0);
    
    if (typeof Tesseract === 'undefined') {
        showToast('OCR indisponível (biblioteca não carregou). Cole o texto da nota manualmente.', 'error');
        stopCamera();
        return;
    }
    showToast('Foto capturada! A processar OCR (precisão variável; confira os itens)...', 'success');

    try {
        const result = await Tesseract.recognize(canvas.toDataURL('image/png'), 'por', {
            logger: m => console.log(m)
        });
        
        const text = result.data.text;
        console.log("OCR Result:", text);
        
        if (text && text.trim()) {
            processReceiptText(text);
            showToast('OCR concluído com sucesso!', 'success');
        } else {
            showToast('Não foi possível extrair texto da imagem.', 'error');
        }
        
        stopCamera();
    } catch (error) {
        console.error('Erro no OCR:', error);
        showToast('Erro ao processar imagem.', 'error');
    }
}

function stopCamera() {
    if (videoStream) {
        videoStream.getTracks().forEach(track => track.stop());
        videoStream = null;
    }
    
    const video = document.getElementById('video');
    const placeholder = document.getElementById('camera-placeholder');
    const startBtn = document.getElementById('start-camera');
    const captureBtn = document.getElementById('capture-photo');
    
    video.srcObject = null;
    video.style.display = 'none';
    placeholder.style.display = 'block';
    startBtn.style.display = 'inline-flex';
    captureBtn.style.display = 'none';
}

function processReceiptText(text) {
    const items = window.PlanejadorUtils.parseReceiptText(text);
    if (items.length > 0) {
        processReceiptItems(items.map(item => `${item.name} 1un - € ${item.price.toFixed(2)}`));
    } else {
        showToast('Nenhum item com preço identificado. Confira o texto ou insira manualmente.', 'warning');
    }
}

// Só processa o texto que o utilizador colou; sem nota de exemplo inventada.
function simulateReceiptScan() {
    const manualText = document.getElementById('manual-receipt').value.trim();
    if (!manualText) {
        showToast('Cole primeiro os itens da nota (um por linha, com preço), ou carregue uma imagem para OCR.', 'warning');
        return;
    }
    processReceiptText(manualText);
}

function processReceiptItems(receiptItems) {
    receiptItems.forEach(itemText => {
        const parts = itemText.split(/ - [€R$] /);
        if (parts.length === 2) {
            const namePart = parts[0];
            const price = parseFloat(parts[1].replace(',', '.'));
            
            const nameMatch = namePart.match(/(.+?)\s*(\d+(?:[.,]\d+)?)(kg|g|L|ml|un|pacote|caixa)?$/i);
            
            let name, quantity = 1, unit = "un";
            
            if (nameMatch) {
                name = nameMatch[1].trim();
                quantity = parseFloat(nameMatch[2].replace(',', '.'));
                unit = nameMatch[3] || "un";
            } else {
                name = namePart;
            }
            
            let category = "Mercado";
            const lowerName = name.toLowerCase();
            if (lowerName.includes('tomate') || lowerName.includes('alface') || lowerName.includes('cenoura') || lowerName.includes('cebola')) {
                category = "Hortifruti";
            } else if (lowerName.includes('leite') || lowerName.includes('queijo') || lowerName.includes('iogurte')) {
                category = "Laticínios";
            } else if (lowerName.includes('frango') || lowerName.includes('carne') || lowerName.includes('peixe')) {
                category = "Açougue";
            } else if (lowerName.includes('pão')) {
                category = "Padaria";
            }
            
            const newId = appData.shoppingList.length > 0 
                ? Math.max(...appData.shoppingList.map(i => i.id)) + 1 
                : 1;
            
            const newItem = {
                id: newId,
                name: name,
                quantity: quantity,
                unit: unit,
                category: category,
                price: price,
                checked: true
            };
            
            appData.shoppingList.push(newItem);
        }
    });
    
    const total = receiptItems.reduce((sum, item) => {
        const price = parseFloat(item.split(/ - [€R$] /)[1]?.replace(',', '.') || '0');
        return sum + price;
    }, 0);
    
    const newExpense = {
        id: appData.expenses.length > 0 ? Math.max(...appData.expenses.map(e => e.id)) + 1 : 1,
        date: formatDate(new Date()),
        store: "Supermercado",
        amount: total,
        items: receiptItems.length
    };
    
    appData.expenses.unshift(newExpense);
    
    updateShoppingList();
    updateExpenses();
    saveDataToStorage();
    
    closeAllModals();
    
    showToast(`Nota fiscal processada: ${receiptItems.length} itens adicionados! Total: ${formatCurrency(total)}`, 'success');
}

function closeAllModals() {
    stopCamera();
    document.querySelectorAll('.modal').forEach(modal => {
        modal.classList.remove('active');
    });
}

// ============================================
// DESPESAS
// ============================================

function addExpense() {
    const store = prompt("Nome do estabelecimento:");
    if (!store) return;
    
    const amount = prompt("Valor total (€):");
    if (!amount || isNaN(amount) || parseFloat(amount) <= 0) return;
    
    const newId = appData.expenses.length > 0 
        ? Math.max(...appData.expenses.map(e => e.id)) + 1 
        : 1;
    
    const newExpense = {
        id: newId,
        date: formatDate(new Date()),
        store: store,
        amount: parseFloat(amount),
        items: 0
    };
    
    appData.expenses.unshift(newExpense);
    updateExpenses();
    updateCharts();
    saveDataToStorage();
    showToast('Despesa adicionada com sucesso!', 'success');
}

// ============================================
// GRÁFICOS
// ============================================

function updateCharts() {
    updateCategoryChart();
    updateTrendChart();
}

function updateCategoryChart() {
    const ctx = document.getElementById('category-chart');
    if (!ctx || typeof Chart === 'undefined') return;
    
    // Soma dos preços da lista atual por categoria (não são despesas registadas)
    const categories = {};
    appData.shoppingList.forEach(item => {
        if (!categories[item.category]) {
            categories[item.category] = 0;
        }
        categories[item.category] += item.price;
    });
    
    if (categoryChart) {
        categoryChart.destroy();
    }
    
    categoryChart = new Chart(ctx, {
        type: 'pie',
        data: {
            labels: Object.keys(categories),
            datasets: [{
                label: 'Gastos por Categoria',
                data: Object.values(categories),
                backgroundColor: [
                    '#2e7d32',
                    '#4caf50',
                    '#ff9800',
                    '#2196f3',
                    '#9c27b0',
                    '#f44336',
                    '#ffc107'
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'bottom'
                }
            }
        }
    });
}

function updateTrendChart() {
    const ctx = document.getElementById('trend-chart');
    if (!ctx || typeof Chart === 'undefined') return;
    
    // Agrupar despesas por semana
    const weeklyData = {};
    appData.expenses.forEach(expense => {
        const date = new Date(expense.date);
        const week = getWeekNumber(date);
        const key = `Semana ${week}`;
        
        if (!weeklyData[key]) {
            weeklyData[key] = 0;
        }
        weeklyData[key] += expense.amount;
    });
    
    if (trendChart) {
        trendChart.destroy();
    }
    
    trendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: Object.keys(weeklyData),
            datasets: [{
                label: 'Gastos Semanais',
                data: Object.values(weeklyData),
                borderColor: '#2e7d32',
                backgroundColor: 'rgba(46, 125, 50, 0.1)',
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true
                }
            }
        }
    });
}

// ============================================
// TRADUÇÃO AUTOMÁTICA
// ============================================

async function translateText(text, fromLang = 'pt', toLang = 'en') {
    if (!text || text.trim() === '') return text;
    
    // Verificar dicionário primeiro
    const lowerText = text.toLowerCase().trim();
    if (fromLang === 'pt' && toLang === 'en' && foodTranslationDict[lowerText]) {
        return foodTranslationDict[lowerText];
    }
    
    // Textos longos não cabem num GET da MyMemory: mantém o original.
    if (text.length > 450) return text;
    try {
        const data = await fetchJson(
            `${TRANSLATE_API}?q=${encodeURIComponent(text)}&langpair=${fromLang}|${toLang}`, 8000);
        const translated = data.responseData?.translatedText;
        if (translated && !/QUERY LENGTH LIMIT|INVALID|MYMEMORY WARNING/i.test(translated)) {
            return translated;
        }
    } catch (error) {
        console.error('Erro na tradução:', error);
    }

    return text; // original se a tradução falhar (declarado na UI como EN)
}

async function translateRecipeToPortuguese(recipe) {
    if (recipe.source === 'spoonacular' || recipe.language === 'pt') {
        return recipe; // Já está em português
    }
    
    try {
        // Traduzir título
        if (recipe.strMeal && !recipe.strMealTranslated) {
            recipe.strMealTranslated = await translateText(recipe.strMeal, 'en', 'pt');
        }
        
        // Traduzir instruções
        if (recipe.strInstructions && !recipe.strInstructionsTranslated) {
            recipe.strInstructionsTranslated = await translateText(recipe.strInstructions, 'en', 'pt');
        }
        
        // Traduzir categoria
        if (recipe.strCategory && !recipe.strCategoryTranslated) {
            recipe.strCategoryTranslated = await translateText(recipe.strCategory, 'en', 'pt');
        }
        
        recipe.language = 'pt';
        recipe.translated = true;
    } catch (error) {
        console.error('Erro ao traduzir receita:', error);
    }
    
    return recipe;
}

function translateSearchTerm(searchTerm) {
    const lowerTerm = searchTerm.toLowerCase().trim();
    
    // Verificar dicionário
    if (foodTranslationDict[lowerTerm]) {
        return {
            pt: searchTerm,
            en: foodTranslationDict[lowerTerm]
        };
    }
    
    // Se não encontrar no dicionário, retornar o termo original
    // A API de tradução será chamada durante a busca
    return {
        pt: searchTerm,
        en: searchTerm
    };
}

// ============================================
// API DE RECEITAS - THEMEALDB E SPOONACULAR
// ============================================

async function searchRecipesOnline() {
    const searchTerm = document.getElementById('recipe-search').value.trim();
    const category = document.getElementById('recipe-category').value;
    const loading = document.getElementById('recipe-loading');
    const library = document.getElementById('recipe-library');
    
    loading.style.display = 'block';
    library.innerHTML = '';
    
    try {
        let recipes = [];
        let spoonacularRecipes = [];
        let mealDbRecipes = [];
        
        // Buscar em ambas as APIs
        if (searchTerm) {
            // Traduzir termo de busca para inglês
            const translatedTerms = translateSearchTerm(searchTerm);
            const englishTerm = await translateText(searchTerm, 'pt', 'en');
            
            // Buscar no TheMealDB (inglês)
            try {
                const mealDbData = await fetchJson(`${MEAL_DB_API}/search.php?s=${encodeURIComponent(englishTerm)}`);
                if (mealDbData.meals) {
                    mealDbRecipes = mealDbData.meals.map(meal => ({ ...meal, source: 'themealdb', language: 'en' }));
                }
            } catch (e) {
                console.error('Erro ao buscar no TheMealDB:', e);
            }
            
            // Buscar no Spoonacular (português)
            try {
                if (!getSpoonacularKey()) throw new Error('Spoonacular opcional sem chave do utilizador');
                const spoonacularData = await fetchJson(
                    `${SPOONACULAR_API}/recipes/complexSearch?query=${encodeURIComponent(searchTerm)}&number=10&language=pt&apiKey=${encodeURIComponent(getSpoonacularKey())}`
                );
                if (spoonacularData.results) {
                    // Buscar detalhes de cada receita
                    const detailsPromises = spoonacularData.results.map(recipe => 
                        fetchJson(`${SPOONACULAR_API}/recipes/${encodeURIComponent(recipe.id)}/information?language=pt&apiKey=${encodeURIComponent(getSpoonacularKey())}`)
                            .catch(() => null)
                    );
                    const details = await Promise.all(detailsPromises);
                    spoonacularRecipes = details.filter(Boolean).map(recipe => ({ ...recipe, source: 'spoonacular', language: 'pt' }));
                }
            } catch (e) {
                console.error('Erro ao buscar no Spoonacular:', e);
            }
        } else if (category) {
            // Buscar por categoria no TheMealDB
            try {
                const mealDbData = await fetchJson(`${MEAL_DB_API}/filter.php?c=${encodeURIComponent(category)}`);
                if (mealDbData.meals) {
                    const detailsPromises = mealDbData.meals.slice(0, 6).map(meal =>
                        fetchJson(`${MEAL_DB_API}/lookup.php?i=${encodeURIComponent(meal.idMeal)}`).catch(() => null)
                    );
                    const details = await Promise.all(detailsPromises);
                    mealDbRecipes = details.filter(d => d?.meals?.[0]).map(d => ({ ...d.meals[0], source: 'themealdb' }));
                }
            } catch (e) {
                console.error('Erro ao buscar no TheMealDB:', e);
            }
            
            // Buscar no Spoonacular por tipo de prato
            try {
                if (!getSpoonacularKey()) throw new Error('Spoonacular opcional sem chave do utilizador');
                const spoonacularData = await fetchJson(
                    `${SPOONACULAR_API}/recipes/complexSearch?type=${encodeURIComponent(category)}&number=6&language=pt&apiKey=${encodeURIComponent(getSpoonacularKey())}`
                );
                if (spoonacularData.results) {
                    const detailsPromises = spoonacularData.results.map(recipe => 
                        fetchJson(`${SPOONACULAR_API}/recipes/${encodeURIComponent(recipe.id)}/information?language=pt&apiKey=${encodeURIComponent(getSpoonacularKey())}`)
                            .catch(() => null)
                    );
                    const details = await Promise.all(detailsPromises);
                    spoonacularRecipes = details.filter(Boolean).map(recipe => ({ ...recipe, source: 'spoonacular', language: 'pt' }));
                }
            } catch (e) {
                console.error('Erro ao buscar no Spoonacular:', e);
            }
        } else {
            // Buscar receitas aleatórias em ambas as APIs
            try {
                const randomPromises = Array.from({ length: 6 }, () =>
                    fetchJson(`${MEAL_DB_API}/random.php`).catch(() => null)
                );
                const randomData = await Promise.all(randomPromises);
                mealDbRecipes = randomData.filter(d => d?.meals?.[0]).map(d => ({ ...d.meals[0], source: 'themealdb', language: 'en' }));
            } catch (e) {
                console.error('Erro ao buscar no TheMealDB:', e);
            }
            
            try {
                if (!getSpoonacularKey()) throw new Error('Spoonacular opcional sem chave do utilizador');
                const spoonacularData = await fetchJson(
                    `${SPOONACULAR_API}/recipes/random?number=6&language=pt&apiKey=${encodeURIComponent(getSpoonacularKey())}`
                );
                if (spoonacularData.recipes) {
                    spoonacularRecipes = spoonacularData.recipes.map(recipe => ({ ...recipe, source: 'spoonacular' }));
                }
            } catch (e) {
                console.error('Erro ao buscar no Spoonacular:', e);
            }
        }
        
        // Combinar receitas de ambas as fontes
        recipes = [...mealDbRecipes, ...spoonacularRecipes];
        
        if (recipes.length === 0) {
            library.innerHTML = '<p style="text-align: center; padding: 40px; color: var(--text-light);">Nenhuma receita encontrada (ou APIs indisponíveis/sem rede). A Spoonacular só é consultada se guardar a sua chave nas Configurações.</p>';
        } else {
            // Traduzir receitas em inglês para português
            const translationPromises = recipes.map(async (recipe) => {
                if (recipe.language === 'en' || (recipe.source === 'themealdb' && !recipe.language)) {
                    return await translateRecipeToPortuguese(recipe);
                }
                return recipe;
            });
            
            const translatedRecipes = await Promise.all(translationPromises);
            
            translatedRecipes.forEach(recipe => {
                const card = createRecipeCardFromAPI(recipe);
                library.appendChild(card);
            });
            
            // Salvar receitas
            appData.recipes = translatedRecipes;
            saveDataToStorage();
        }
    } catch (error) {
        console.error('Erro ao buscar receitas:', error);
        library.innerHTML = '<p style="text-align: center; padding: 40px; color: var(--danger-color);">Erro ao carregar receitas. Tente novamente.</p>';
        showToast('Erro ao buscar receitas', 'error');
    } finally {
        loading.style.display = 'none';
    }
}

function createRecipeCardFromAPI(recipe) {
    const card = document.createElement('div');
    card.className = 'recipe-card';
    
    let imgUrl, title, category, recipeId, source, language;
    
    if (recipe.source === 'spoonacular') {
        imgUrl = window.PlanejadorUtils.isSafeHttpUrl(recipe.image) ? recipe.image : '';
        title = recipe.title || recipe.name;
        category = recipe.dishTypes?.[0] || recipe.cuisines?.[0] || 'Geral';
        recipeId = recipe.id;
        source = 'spoonacular';
        language = recipe.language || 'pt';
    } else {
        imgUrl = window.PlanejadorUtils.isSafeHttpUrl(recipe.strMealThumb || recipe.image) ? (recipe.strMealThumb || recipe.image) : '';
        title = recipe.strMealTranslated || recipe.strMeal || recipe.name;
        category = recipe.strCategoryTranslated || recipe.strCategory || 'Geral';
        recipeId = recipe.idMeal || recipe.id;
        source = recipe.source || 'themealdb';
        language = recipe.language || (recipe.translated ? 'pt' : 'en');
    }
    
    card.innerHTML = `
        <div class="recipe-img" style="background-image: url('${escapeHTML(imgUrl)}');"></div>
        <div class="recipe-info">
            <div class="recipe-title">${escapeHTML(title)}</div>
            <div class="recipe-meta">
                <span><i class="fas fa-tag"></i> ${escapeHTML(category)}</span>
                <span><i class="fas fa-language"></i> ${language === 'pt' ? 'PT' : 'EN'} ${recipe.translated ? '🔄' : ''}</span>
            </div>
            <button class="btn btn-outline" style="margin-top: 10px; width: 100%; font-size: 0.9rem;" onclick="showRecipeDetails('${escapeHTML(String(recipeId))}', '${escapeHTML(source)}')">
                <i class="fas fa-eye"></i> Ver Detalhes
            </button>
        </div>
    `;
    
    return card;
}

async function showRecipeDetails(recipeId, source = 'themealdb') {
    try {
        const modal = document.getElementById('recipe-modal');
        const modalTitle = document.getElementById('recipe-modal-title');
        const modalBody = document.getElementById('recipe-modal-body');
        
        let recipe, ingredients = [], instructions = '', image = '', title = '', category = '';
        
        if (source === 'spoonacular') {
            if (!getSpoonacularKey()) {
                showToast('Guarde a sua chave Spoonacular nas Configurações para ver esta receita.', 'warning');
                return;
            }
            recipe = await fetchJson(`${SPOONACULAR_API}/recipes/${encodeURIComponent(recipeId)}/information?language=pt&apiKey=${encodeURIComponent(getSpoonacularKey())}`);
            
            title = recipe.title || recipe.name;
            image = recipe.image || '';
            category = recipe.dishTypes?.[0] || recipe.cuisines?.[0] || 'Geral';
            instructions = recipe.instructions || recipe.summary || 'Instruções não disponíveis.';
            
            if (recipe.extendedIngredients) {
                ingredients = recipe.extendedIngredients.map(ing => 
                    `${ing.amount} ${ing.unit} ${ing.name}`
                );
            }
        } else {
            const data = await fetchJson(`${MEAL_DB_API}/lookup.php?i=${encodeURIComponent(recipeId)}`);
            
            if (!data.meals || data.meals.length === 0) {
                showToast('Receita não encontrada', 'error');
                return;
            }
            
            recipe = data.meals[0];
            
            // Traduzir automaticamente para português
            title = await translateText(recipe.strMeal, 'en', 'pt');
            image = recipe.strMealThumb;
            category = await translateText(recipe.strCategory, 'en', 'pt');
            instructions = await translateText(recipe.strInstructions, 'en', 'pt');
            
            for (let i = 1; i <= 20; i++) {
                const ingredient = recipe[`strIngredient${i}`];
                const measure = recipe[`strMeasure${i}`];
                if (ingredient && ingredient.trim()) {
                    const translatedIngredient = await translateText(ingredient, 'en', 'pt');
                    ingredients.push(`${measure || ''} ${translatedIngredient}`.trim());
                }
            }
        }
        
        modalTitle.innerHTML = `<i class="fas fa-book"></i> ${escapeHTML(title)}`;
        modalBody.innerHTML = `
            <div style="text-align: center; margin-bottom: 20px;">
                ${window.PlanejadorUtils.isSafeHttpUrl(image) ? `<img src="${escapeHTML(image)}" alt="${escapeHTML(title)}" style="max-width: 100%; border-radius: var(--radius);">` : ''}
            </div>
            <div style="margin-bottom: 20px;">
                <h4 style="color: var(--primary-dark); margin-bottom: 10px;"><i class="fas fa-info-circle"></i> Informações</h4>
                <p><strong>Categoria:</strong> ${escapeHTML(category)}</p>
                ${source === 'spoonacular' && recipe.readyInMinutes ? `<p><strong>Tempo de preparo:</strong> ${escapeHTML(recipe.readyInMinutes)} minutos</p>` : ''}
                ${source === 'spoonacular' && recipe.servings ? `<p><strong>Porções:</strong> ${escapeHTML(recipe.servings)}</p>` : ''}
                ${source === 'themealdb' && recipe.strArea ? `<p><strong>Origem:</strong> ${escapeHTML(recipe.strArea)}</p>` : ''}
                ${source === 'themealdb' && recipe.strTags ? `<p><strong>Tags:</strong> ${escapeHTML(recipe.strTags)}</p>` : ''}
            </div>
            <div style="margin-bottom: 20px;">
                <h4 style="color: var(--primary-dark); margin-bottom: 10px;"><i class="fas fa-list"></i> Ingredientes</h4>
                <ul style="list-style: none; padding: 0;">
                    ${ingredients.map(ing => `<li style="padding: 5px 0; border-bottom: 1px dashed var(--border-color);">${escapeHTML(ing)}</li>`).join('')}
                </ul>
            </div>
            <div>
                <h4 style="color: var(--primary-dark); margin-bottom: 10px;"><i class="fas fa-book-open"></i> Instruções</h4>
                <p style="white-space: pre-line; line-height: 1.8;">${escapeHTML(instructions)}</p>
            </div>
            ${source === 'themealdb' && window.PlanejadorUtils.isSafeHttpUrl(recipe.strYoutube) ? `
                <div style="margin-top: 20px; text-align: center;">
                    <a href="${escapeHTML(recipe.strYoutube)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">
                        <i class="fab fa-youtube"></i> Ver no YouTube
                    </a>
                </div>
            ` : ''}
            ${source === 'spoonacular' && window.PlanejadorUtils.isSafeHttpUrl(recipe.sourceUrl) ? `
                <div style="margin-top: 20px; text-align: center;">
                    <a href="${escapeHTML(recipe.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">
                        <i class="fas fa-external-link-alt"></i> Ver Receita Original
                    </a>
                </div>
            ` : ''}
        `;
        
        modal.classList.add('active');
    } catch (error) {
        console.error('Erro ao carregar receita:', error);
        showToast('Erro ao carregar detalhes da receita', 'error');
    }
}

// ============================================
// EDIÇÃO DE REFEIÇÕES NO CARDÁPIO
// ============================================

function editMeal(day, mealIndex) {
    const meal = appData.mealPlan[day][mealIndex];
    const newTime = prompt("Horário da refeição:", meal.time);
    if (newTime === null) return;
    
    const newMeal = prompt("Nome da refeição:", meal.meal);
    if (newMeal === null) return;
    
    appData.mealPlan[day][mealIndex] = {
        time: newTime,
        meal: newMeal
    };
    
    updateMealPlan();
    saveDataToStorage();
    showToast('Refeição atualizada!', 'success');
}

function addMealToDay(day) {
    const time = prompt("Horário da refeição (ex: Café, Almoço, Jantar):");
    if (!time) return;
    
    const meal = prompt("Nome da refeição:");
    if (!meal) return;
    
    if (!appData.mealPlan[day]) {
        appData.mealPlan[day] = [];
    }
    
    appData.mealPlan[day].push({
        time: time,
        meal: meal
    });
    
    updateMealPlan();
    saveDataToStorage();
    showToast('Refeição adicionada!', 'success');
}

function deleteMeal(day, mealIndex) {
    if (confirm("Tem certeza que deseja remover esta refeição?")) {
        appData.mealPlan[day].splice(mealIndex, 1);
        updateMealPlan();
        saveDataToStorage();
        showToast('Refeição removida!', 'success');
    }
}

// ============================================
// INVENTÁRIO DA CASA
// ============================================

function updateInventory() {
    const inventoryList = document.getElementById('inventory-list');
    if (!inventoryList) return;
    
    inventoryList.innerHTML = '';
    
    if (appData.inventory.length === 0) {
        inventoryList.innerHTML = '<p style="text-align: center; padding: 40px; color: var(--text-light);">Nenhum item no inventário ainda. Marque itens como comprados na lista de compras para adicioná-los automaticamente.</p>';
        return;
    }
    
    appData.inventory.forEach(item => {
        const div = document.createElement('div');
        div.className = 'shopping-item';
        div.innerHTML = `
            <div class="item-info" style="flex: 1;">
                <div class="item-name">${escapeHTML(item.name)}</div>
                <div class="item-details">
                    <span>${escapeHTML(item.quantity)} ${escapeHTML(item.unit)}</span>
                    <span>Categoria: ${escapeHTML(item.category)}</span>
                    <span>Adicionado em: ${new Date(item.addedDate).toLocaleDateString('pt-PT')}</span>
                </div>
            </div>
            <div class="item-actions">
                <button class="edit-item" onclick="editInventoryItem(${item.id})">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="delete-item" onclick="deleteInventoryItem(${item.id})">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `;
        inventoryList.appendChild(div);
    });
}

function addToInventory(item) {
    // Verificar se o item já existe no inventário
    const existingItem = appData.inventory.find(inv => 
        inv.name.toLowerCase() === item.name.toLowerCase() && inv.unit === item.unit
    );
    
    if (existingItem) {
        // Atualizar quantidade
        existingItem.quantity += item.quantity;
        existingItem.addedDate = new Date().toISOString();
    } else {
        // Adicionar novo item
        const newId = appData.inventory.length > 0 
            ? Math.max(...appData.inventory.map(i => i.id)) + 1 
            : 1;
        
        appData.inventory.push({
            id: newId,
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            category: item.category,
            addedDate: new Date().toISOString()
        });
    }
    
    updateInventory();
    saveDataToStorage();
}

function editInventoryItem(id) {
    const item = appData.inventory.find(i => i.id === id);
    if (!item) return;
    
    const newQuantity = prompt("Nova quantidade:", item.quantity);
    if (newQuantity === null || isNaN(newQuantity) || parseFloat(newQuantity) <= 0) return;

    item.quantity = parseFloat(newQuantity);
    updateInventory();
    saveDataToStorage();
    showToast('Item atualizado!', 'success');
}

function deleteInventoryItem(id) {
    if (confirm("Tem certeza que deseja remover este item do inventário?")) {
        appData.inventory = appData.inventory.filter(item => item.id !== id);
        updateInventory();
        saveDataToStorage();
        showToast('Item removido!', 'success');
    }
}

// ============================================================
// PREÇOS NAS LOJAS (sem fonte ligada: links oficiais, sem scraping)
// ============================================================

// Não há base de preços nem promoções nesta app: preços inventados ou
// scraping via proxy público seriam enganadores e frágeis. O botão de cada
// item abre a pesquisa oficial da loja para o utilizador conferir o preço
// atual e escrevê-lo na lista.
function showStoreSearchLinks(productName) {
    let modal = document.getElementById('comparison-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'comparison-modal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header">
                    <h3>Ver preço na loja: <span id="comp-product-name"></span></h3>
                    <button class="close-modal">&times;</button>
                </div>
                <div class="modal-body">
                    <p style="color: var(--text-light); margin-bottom: 15px;">
                        A app não tem preços de supermercado ligados. Abra a pesquisa
                        oficial da loja, confira o preço atual e escreva-o no item.
                    </p>
                    <div id="comparison-results-list" class="comparison-list"></div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        modal.querySelector('.close-modal').onclick = () => modal.classList.remove('active');
    }
    document.getElementById('comp-product-name').textContent = productName;
    const list = document.getElementById('comparison-results-list');
    list.innerHTML = window.PlanejadorUtils.supermarketSearchUrls(productName).map(({ store, url }) => `
        <div class="comparison-item">
            <div class="comp-store">${escapeHTML(store)}</div>
            <a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">
                Pesquisar "${escapeHTML(productName)}"
            </a>
        </div>
    `).join('');
    modal.classList.add('active');
}

function displayPromotions() {
    const promotionsList = document.getElementById('promotions-list');
    if (!promotionsList) return;
    promotionsList.innerHTML = `
        <p style="text-align: center; padding: 30px; color: var(--text-light);">
            Sem fonte de preços/promoções ligada: esta app não inventa ofertas.
            Use o botão de pesquisa em cada item da lista para abrir a loja
            (Continente/Auchan) e conferir o preço atual.
        </p>`;
}

// ============================================
// CONFIGURAÇÕES
// ============================================

function saveSettings() {
    const monthly = parseFloat(document.getElementById('monthly-budget').value);
    const people = parseInt(document.getElementById('settings-people').value, 10);
    appData.settings.userName = document.getElementById('user-name').value.trim() || appData.settings.userName;
    if (Number.isFinite(monthly) && monthly >= 0) appData.monthlyBudget = monthly;
    if (Number.isInteger(people) && people >= 1 && people <= 10) appData.peopleCount = people;
    appData.settings.unitPreference = document.getElementById('unit-preference').value;
    appData.settings.notifications.shopping = document.getElementById('notif-shopping').checked;
    appData.settings.notifications.recipes = document.getElementById('notif-recipes').checked;

    const keyInput = document.getElementById('spoonacular-key');
    const typedKey = keyInput?.value.trim();
    try {
        if (typedKey) localStorage.setItem(SPOONACULAR_KEY_STORAGE, typedKey);
        if (document.getElementById('spoonacular-key-clear')?.checked) {
            localStorage.removeItem(SPOONACULAR_KEY_STORAGE);
        }
    } catch (e) {
        console.error('Erro ao guardar chave:', e);
    }
    if (keyInput) keyInput.value = '';

    updatePeopleCount();
    updateSettingsUI();
    saveDataToStorage();
    showToast('Configurações guardadas!', 'success');
}

function resetSettings() {
    if (confirm("Deseja restaurar as configurações padrão?")) {
        appData.settings = {
            userName: "Família de 2 Pessoas",
            unitPreference: "g",
            currency: "EUR",
            notifications: {
                shopping: true,
                recipes: false
            }
        };
        appData.monthlyBudget = 1000;
        appData.peopleCount = 2;
        updateSettingsUI();
        updatePeopleCount();
        saveDataToStorage();
        showToast('Configurações restauradas!', 'success');
    }
}

// ============================================
// EXPORTAÇÃO
// ============================================

function exportData() {
    // A chave Spoonacular vive fora de appData e nunca entra na exportação.
    const { promotions, ...exportable } = appData;
    const data = {
        appData: exportable,
        exportDate: new Date().toISOString(),
        exportType: "Planejador Alimentar"
    };
    
    const dataStr = JSON.stringify(data, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `planejador-alimentar-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    showToast('Dados exportados com sucesso!', 'success');
}

async function importData(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
        const parsed = JSON.parse(await file.text());
        const clean = window.PlanejadorUtils.sanitizeAppData(parsed);
        if (!clean) {
            showToast('Ficheiro não reconhecido: nada foi importado.', 'error');
            return;
        }
        if (!confirm('Substituir os dados atuais pelos do ficheiro importado?')) return;
        Object.assign(appData, clean);
        updateUI();
        updateInventory();
        saveDataToStorage();
        showToast('Dados importados!', 'success');
    } catch (error) {
        console.error('Erro ao importar:', error);
        showToast('Erro ao importar: ficheiro inválido. Nada foi alterado.', 'error');
    }
}

// ============================================
// UTILITÁRIOS
// ============================================

function getWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function formatDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// formatCurrency já foi definida no topo do arquivo

function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s forwards';
        setTimeout(() => {
            if (toast.parentNode) {
                document.body.removeChild(toast);
            }
        }, 300);
    }, 3000);
}

// Fechar modais ao clicar fora
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        closeAllModals();
    }
});

