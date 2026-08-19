import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["container", "content", "loading", "error", "empty", "loadMore", "loadMoreContainer"]
  static values = { url: String }
  
  connect() {
    console.log("Activity timeline controller connected")
    this.currentPage = 1
    this.totalPages = 1
    this.currentFilters = {}
    this.loadInitialData()
  }
  
  async loadInitialData() {
    this.showLoading()
    await this.loadData(1, true)
  }
  
  async applyFilters(filters) {
    this.currentFilters = filters
    this.currentPage = 1
    this.showLoading()
    await this.loadData(1, true)
  }
  
  async refresh() {
    this.currentPage = 1
    this.showLoading()
    await this.loadData(1, true)
  }
  
  async retry() {
    this.showLoading()
    await this.loadData(this.currentPage, this.currentPage === 1)
  }
  
  async loadMore() {
    if (this.currentPage < this.totalPages) {
      this.showLoadMoreLoading()
      await this.loadData(this.currentPage + 1, false)
    }
  }
  
  async loadData(page, replace = false) {
    try {
      const params = new URLSearchParams({
        page: page,
        ...this.currentFilters,
        ...(this.currentFilters.period && this.getPeriodDates(this.currentFilters.period))
      })
      
      // Remove empty parameters
      for (let [key, value] of [...params.entries()]) {
        if (!value || value === 'null' || value === 'undefined') {
          params.delete(key)
        }
      }
      
      const response = await fetch(`${this.urlValue}?${params}`)
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      
      const data = await response.json()
      
      if (replace) {
        this.renderInitialData(data)
      } else {
        this.appendData(data)
      }
      
      this.currentPage = data.current_page
      this.totalPages = data.total_pages
      
      this.updateLoadMoreButton()
      this.updateFiltersResultCount(data)
      
    } catch (error) {
      console.error("Error loading activity data:", error)
      this.showError()
    }
  }
  
  renderInitialData(data) {
    this.hideAll()
    
    if (data.breadcrumbs && data.breadcrumbs.length > 0) {
      this.contentTarget.innerHTML = this.renderBreadcrumbs(data.breadcrumbs)
      this.showContent()
    } else {
      this.showEmpty()
    }
  }
  
  appendData(data) {
    if (data.breadcrumbs && data.breadcrumbs.length > 0) {
      const newItems = this.renderBreadcrumbs(data.breadcrumbs)
      this.contentTarget.insertAdjacentHTML('beforeend', newItems)
    }
    this.hideLoadMoreLoading()
  }
  
  renderBreadcrumbs(breadcrumbs) {
    return breadcrumbs.map(breadcrumb => this.renderBreadcrumb(breadcrumb)).join('')
  }
  
  renderBreadcrumb(breadcrumb) {
    const actionIcon = this.getActionIcon(breadcrumb.action_type)
    const actionColor = this.getActionColor(breadcrumb.action_type)
    const timeAgo = this.timeAgo(new Date(breadcrumb.created_at))
    
    return `
      <div class="relative pb-8">
        <span class="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200" aria-hidden="true"></span>
        <div class="relative flex space-x-3">
          <div>
            <span class="h-8 w-8 rounded-full ${actionColor} flex items-center justify-center ring-8 ring-white">
              ${actionIcon}
            </span>
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-start justify-between">
              <div class="flex-1">
                <p class="text-sm text-gray-900">
                  ${breadcrumb.message || 'Action non documentée'}
                </p>
                <div class="mt-1 flex items-center space-x-2 text-xs text-gray-500">
                  ${breadcrumb.project_name ? `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">${breadcrumb.project_name}</span>` : ''}
                  ${breadcrumb.person_name ? `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800">${breadcrumb.person_name}</span>` : ''}
                </div>
              </div>
              <div class="flex-shrink-0 text-xs text-gray-500">
                ${timeAgo}
              </div>
            </div>
            ${breadcrumb.url ? `
              <div class="mt-2">
                <a href="${breadcrumb.url}" class="inline-flex items-center text-sm text-blue-600 hover:text-blue-800">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                  Voir détail
                </a>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `
  }
  
  getActionIcon(actionType) {
    const icons = {
      view: '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>',
      create: '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" /></svg>',
      update: '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>',
      delete: '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>',
      graph: '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2-2V7a2 2 0 012-2h2a2 2 0 002 2v2a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 00-2 2h-2a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>',
      analysis: '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>'
    }
    return icons[actionType] || icons.view
  }
  
  getActionColor(actionType) {
    const colors = {
      view: 'bg-blue-500',
      create: 'bg-green-500', 
      update: 'bg-yellow-500',
      delete: 'bg-red-500',
      graph: 'bg-purple-500',
      analysis: 'bg-indigo-500'
    }
    return colors[actionType] || 'bg-gray-500'
  }
  
  getPeriodDates(period) {
    const now = new Date()
    let startDate
    
    switch (period) {
      case 'today':
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        break
      case 'week':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        break
      case 'month':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1)
        break
      case 'quarter':
        const quarterStart = Math.floor(now.getMonth() / 3) * 3
        startDate = new Date(now.getFullYear(), quarterStart, 1)
        break
      case 'year':
        startDate = new Date(now.getFullYear(), 0, 1)
        break
      default:
        return {}
    }
    
    return {
      start_date: startDate.toISOString().split('T')[0],
      end_date: now.toISOString().split('T')[0]
    }
  }
  
  timeAgo(date) {
    const now = new Date()
    const diff = now - date
    const minutes = Math.floor(diff / 60000)
    const hours = Math.floor(diff / 3600000)
    const days = Math.floor(diff / 86400000)
    
    if (minutes < 1) return "À l'instant"
    if (minutes < 60) return `Il y a ${minutes} min`
    if (hours < 24) return `Il y a ${hours}h`
    if (days < 7) return `Il y a ${days}j`
    
    return date.toLocaleDateString('fr-FR', { 
      day: 'numeric', 
      month: 'short',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
    })
  }
  
  updateLoadMoreButton() {
    if (this.currentPage < this.totalPages) {
      this.showLoadMoreButton()
    } else {
      this.hideLoadMoreButton()
    }
  }
  
  updateFiltersResultCount(data) {
    const filtersController = this.getFiltersController()
    if (filtersController) {
      const displayedCount = data.breadcrumbs ? data.breadcrumbs.length : 0
      filtersController.updateResultCount(displayedCount, data.total_count)
    }
  }
  
  getFiltersController() {
    const filtersElement = document.querySelector('[data-controller*="activity-filters"]')
    if (filtersElement) {
      return this.application.getControllerForElementAndIdentifier(filtersElement, "activity-filters")
    }
    return null
  }
  
  // State management methods
  showLoading() {
    this.hideAll()
    this.loadingTarget.classList.remove('hidden')
  }
  
  showContent() {
    this.hideAll()
    this.contentTarget.classList.remove('hidden')
  }
  
  showError() {
    this.hideAll()
    this.errorTarget.classList.remove('hidden')
  }
  
  showEmpty() {
    this.hideAll()
    this.emptyTarget.classList.remove('hidden')
  }
  
  showLoadMoreButton() {
    this.loadMoreContainerTarget.classList.remove('hidden')
  }
  
  hideLoadMoreButton() {
    this.loadMoreContainerTarget.classList.add('hidden')
  }
  
  showLoadMoreLoading() {
    this.loadMoreTarget.innerHTML = `
      <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-blue-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
      </svg>
      Chargement...
    `
    this.loadMoreTarget.disabled = true
  }
  
  hideLoadMoreLoading() {
    this.loadMoreTarget.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" class="-ml-1 mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
      </svg>
      Charger plus d'activités
    `
    this.loadMoreTarget.disabled = false
  }
  
  hideAll() {
    this.loadingTarget.classList.add('hidden')
    this.contentTarget.classList.add('hidden') 
    this.errorTarget.classList.add('hidden')
    this.emptyTarget.classList.add('hidden')
  }
};
