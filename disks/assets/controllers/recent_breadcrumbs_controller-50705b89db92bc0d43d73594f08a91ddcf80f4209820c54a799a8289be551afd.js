// app/javascript/controllers/recent_breadcrumbs_controller.js
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["list"]
  static values = {
    projectId: { type: Number, default: null },
    perPage: { type: Number, default: 10 },
    autoRefresh: { type: Boolean, default: true },
    refreshInterval: { type: Number, default: 60 } // en secondes
  }
  
  connect() {
    this.page = 1;
    this.loading = false;
    this.allLoaded = false;
    
    this.loadBreadcrumbs();
    
    // Ne configurer le rafraîchissement automatique que si activé
    if (this.autoRefreshValue) {
      this.refreshTimer = setInterval(() => this.refreshBreadcrumbs(), this.refreshIntervalValue * 1000);
    }
    
    // Observer pour l'infinite scroll
    this.createIntersectionObserver();
  }
  
  disconnect() {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
    }
    
    if (this.observer) {
      this.observer.disconnect();
    }
  }
  
  createIntersectionObserver() {
    // Créer un élément sentinelle pour l'infinite scroll
    this.sentinel = document.createElement('div');
    this.sentinel.classList.add('breadcrumbs-sentinel');
    this.sentinel.style.height = '1px';
    this.listTarget.appendChild(this.sentinel);
    
    // Configurer l'observateur d'intersection
    this.observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && !this.loading && !this.allLoaded) {
        this.loadMore();
      }
    });
    
    this.observer.observe(this.sentinel);
  }
  
  refreshBreadcrumbs() {
    // Rafraîchir uniquement la première page sans afficher de loader
    this.page = 1;
    this.allLoaded = false;
    
    this.fetchBreadcrumbs(true)
      .then(data => {
        // Remplacer le contenu actuel par les données rafraîchies
        this.renderInitialBreadcrumbs(data);
      })
      .catch(error => {
        console.error('Erreur lors du rafraîchissement:', error);
      });
  }
  
  loadBreadcrumbs() {
    if (this.loading) return;
    
    this.loading = true;
    this.page = 1;
    this.allLoaded = false;
    
    // Montrer un état de chargement
    if (this.hasListTarget && !this.listTarget.querySelector('.breadcrumbs-loading')) {
      this.showLoadingState();
    }
    
    this.fetchBreadcrumbs()
      .then(data => {
        this.renderInitialBreadcrumbs(data);
      })
      .catch(error => {
        console.error('Erreur lors du chargement:', error);
        this.renderError();
      })
      .finally(() => {
        this.loading = false;
      });
  }
  
  loadMore() {
    if (this.loading || this.allLoaded) return;
    
    this.loading = true;
    this.page += 1;
    
    // Ajouter un indicateur de chargement pour l'infinite scroll
    this.showLoadMoreIndicator();
    
    this.fetchBreadcrumbs()
      .then(data => {
        // Supprimer l'indicateur de chargement
        this.removeLoadMoreIndicator();
        
        if (data.breadcrumbs.length === 0) {
          this.allLoaded = true;
          return;
        }
        
        // Ajouter les nouveaux breadcrumbs à la liste existante
        this.appendBreadcrumbs(data.breadcrumbs);
      })
      .catch(error => {
        console.error('Erreur lors du chargement de plus de breadcrumbs:', error);
        this.removeLoadMoreIndicator();
      })
      .finally(() => {
        this.loading = false;
      });
  }
  
  async fetchBreadcrumbs(silent = false) {
    const url = new URL('/recent_breadcrumbs', window.location.origin);
    
    // Ajouter les paramètres de pagination et de filtrage
    url.searchParams.append('page', this.page);
    url.searchParams.append('per_page', this.perPageValue);
    
    if (this.projectIdValue) {
      url.searchParams.append('project_id', this.projectIdValue);
    }
    
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      },
      credentials: 'same-origin'
    });
    
    if (!response.ok) {
      throw new Error(`Erreur HTTP: ${response.status}`);
    }
    
    return response.json();
  }
  
  renderInitialBreadcrumbs(data) {
    if (!this.hasListTarget) return;
    
    // Vider le contenu actuel
    while (this.listTarget.firstChild) {
      this.listTarget.removeChild(this.listTarget.firstChild);
    }
    
    if (!data.breadcrumbs || data.breadcrumbs.length === 0) {
      this.renderEmptyState();
      this.allLoaded = true;
      return;
    }
    
    // Créer un conteneur pour les breadcrumbs
    const container = document.createElement('div');
    container.className = 'divide-y divide-gray-100';
    container.innerHTML = '<ul class="space-y-0"></ul>';
    
    const list = container.querySelector('ul');
    
    // Ajouter chaque breadcrumb
    data.breadcrumbs.forEach(breadcrumb => {
      const item = this.createBreadcrumbElement(breadcrumb);
      list.appendChild(item);
    });
    
    // Ajouter le conteneur à la liste
    this.listTarget.appendChild(container);
    
    // Ajouter le pied de page avec le compteur et les boutons
    this.renderFooter(data);
    
    // Recréer la sentinelle pour l'infinite scroll
    this.createIntersectionObserver();
  }
  
  appendBreadcrumbs(breadcrumbs) {
    if (!this.hasListTarget || breadcrumbs.length === 0) return;
    
    const list = this.listTarget.querySelector('ul');
    if (!list) return;
    
    // Ajouter chaque nouveau breadcrumb
    breadcrumbs.forEach(breadcrumb => {
      const item = this.createBreadcrumbElement(breadcrumb);
      list.appendChild(item);
    });
  }
  

  createBreadcrumbElement(breadcrumb) {
    const li = document.createElement('li');
    li.className = 'py-3 border-b border-gray-100 last:border-0 hover:bg-gray-50 transition-colors';
    
    // Déterminer l'icône en fonction du type d'action
    let iconPath = '';
    let iconColor = 'text-blue-500';
    
    switch (breadcrumb.action_type) {
      case 'view':
        iconPath = 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z';
        break;
      case 'create':
        iconPath = 'M12 6v6m0 0v6m0-6h6m-6 0H6';
        iconColor = 'text-green-500';
        break;
      case 'update':
        iconPath = 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z';
        iconColor = 'text-amber-500';
        break;
      case 'delete':
        iconPath = 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16';
        iconColor = 'text-red-500';
        break;
      case 'graph':
        iconPath = 'M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z';
        iconColor = 'text-purple-500';
        break;
      case 'analysis':
        iconPath = 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2';
        iconColor = 'text-indigo-500';
        break;
      case 'event':
        iconPath = 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z';
        iconColor = 'text-teal-500';
        break;
      default:
        iconPath = 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z';
    }
    
    // Formater la date
    const formattedDate = this.formatDate(breadcrumb.date);
    
    // Créer le HTML pour le breadcrumb avec l'icône appropriée
    li.innerHTML = `
      <div class="flex items-start">
        <div class="flex-shrink-0 mt-1.5">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 ${iconColor}" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${iconPath}" />
          </svg>
        </div>
        <div class="ml-3 flex-1">
          <p class="text-sm text-gray-700">${breadcrumb.message}</p>
          <div class="flex justify-between items-center mt-1">
            <p class="text-xs text-gray-500">${formattedDate}</p>
            ${breadcrumb.url ? `
              <a href="${breadcrumb.url}" class="text-xs text-blue-600 hover:text-blue-800 transition-colors">
                Voir
              </a>
            ` : ''}
          </div>
        </div>
      </div>
    `;
    
    return li;
  }

  renderFooter(data) {
    if (!this.hasListTarget) return;
    
    const footer = document.createElement('div');
    footer.className = 'pt-3 pb-1 px-3 border-t border-gray-200 flex justify-between items-center';
    
    // Afficher le nombre total de breadcrumbs et d'autres informations de pagination
    const totalText = data.total_count === 1 
      ? '1 événement récent' 
      : `${data.total_count} événements récents`;
    
    const pageInfo = data.total_pages > 1 
      ? `Page ${data.current_page}/${data.total_pages}` 
      : '';
    
    footer.innerHTML = `
      <span class="text-xs text-gray-500">${totalText} ${pageInfo}</span>
      <div class="flex space-x-2">
        <button class="flex items-center text-xs text-blue-600 hover:text-blue-800 transition-colors" data-action="click->recent-breadcrumbs#loadBreadcrumbs">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Rafraîchir
        </button>
        ${data.total_count > this.perPageValue ? `
          <button class="text-xs text-blue-600 hover:text-blue-800 transition-colors" data-action="click->recent-breadcrumbs#loadMore">
            Voir plus
          </button>
        ` : ''}
      </div>
    `;
    
    this.listTarget.appendChild(footer);
  }

  showLoadingState() {
    if (!this.hasListTarget) return;
    
    // Ne montrer le loader que lors du premier chargement, pas lors des rafraîchissements
    if (this.listTarget.innerHTML.trim() === '' || !this.listTarget.querySelector('ul')) {
      this.listTarget.innerHTML = `
        <div class="flex justify-center items-center h-16 breadcrumbs-loading">
          <div class="animate-pulse flex space-x-4 w-full">
            <div class="flex-1 space-y-3">
              <div class="h-2 bg-gray-200 rounded"></div>
              <div class="h-2 bg-gray-200 rounded"></div>
              <div class="h-2 bg-gray-200 rounded w-1/2"></div>
            </div>
          </div>
        </div>
      `;
    }
  }

  showLoadMoreIndicator() {
    if (!this.hasListTarget) return;
    
    // Supprimer l'indicateur existant s'il y en a un
    this.removeLoadMoreIndicator();
    
    // Créer un nouvel indicateur de chargement
    const indicator = document.createElement('div');
    indicator.className = 'py-3 text-center breadcrumbs-loading-more';
    indicator.innerHTML = `
      <div class="inline-block animate-pulse">
        <svg class="animate-spin h-4 w-4 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </div>
      <span class="text-xs text-gray-500 ml-2">Chargement...</span>
    `;
    
    this.listTarget.appendChild(indicator);
  }

  removeLoadMoreIndicator() {
    if (!this.hasListTarget) return;
    
    const indicator = this.listTarget.querySelector('.breadcrumbs-loading-more');
    if (indicator) {
      indicator.remove();
    }
  }

  renderEmptyState() {
    if (!this.hasListTarget) return;
    
    this.listTarget.innerHTML = `
      <div class="py-6 text-center text-gray-500">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10 mx-auto mb-2 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p>Aucun événement récent à afficher.</p>
        <p class="text-sm mt-1">Les activités apparaîtront ici quand vous interagirez avec l'application.</p>
      </div>
    `;
  }

  renderError() {
    if (!this.hasListTarget) return;
    
    this.listTarget.innerHTML = `
      <div class="py-6 text-center">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10 mx-auto mb-2 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <p class="text-red-600 font-medium">Impossible de charger les événements récents.</p>
        <p class="text-gray-600 text-sm mb-4">Une erreur est survenue lors de la communication avec le serveur.</p>
        <button class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-md shadow-sm transition-colors" data-action="click->recent-breadcrumbs#loadBreadcrumbs">
          Réessayer
        </button>
      </div>
    `;
  }

  formatDate(dateString) {
    // Vérifier si dateString est défini
    if (!dateString) return "Date inconnue";
    
    try {
      // Essayez de parser la date
      const date = new Date(dateString);
      
      // Vérifier si la date est valide
      if (isNaN(date.getTime())) {
        return "Date invalide";
      }
      
      // Calculer le temps écoulé
      const now = new Date();
      const diffMs = now - date;
      const diffSec = Math.floor(diffMs / 1000);
      const diffMin = Math.floor(diffSec / 60);
      const diffHour = Math.floor(diffMin / 60);
      const diffDay = Math.floor(diffHour / 24);
      
      // Format relatif pour les dates récentes
      if (diffSec < 60) {
        return "À l'instant";
      } else if (diffMin < 60) {
        return `Il y a ${diffMin} ${diffMin === 1 ? 'minute' : 'minutes'}`;
      } else if (diffHour < 24) {
        return `Il y a ${diffHour} ${diffHour === 1 ? 'heure' : 'heures'}`;
      } else if (diffDay < 7) {
        return `Il y a ${diffDay} ${diffDay === 1 ? 'jour' : 'jours'}`;
      } else {
        // Formatter la date en français pour les dates plus anciennes
        return new Intl.DateTimeFormat('fr-FR', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit'
        }).format(date);
      }
    } catch (error) {
      console.error("Erreur lors du formatage de la date:", error, dateString);
      return "Date invalide";
    }
  }
};
