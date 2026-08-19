import { Controller } from "@hotwired/stimulus"

// Connects to data-controller="medication-matches"
export default class extends Controller {
  static targets = ["content", "loadingIndicator", "loadMoreButton"]
  static values = { 
    url: String,
    page: Number,
    hasMore: Boolean,
    loading: Boolean 
  }

  connect() {
    console.log("Medication matches controller connected")
    this.pageValue = this.pageValue || 1
    this.loadingValue = false
    
    // Observer pour le lazy loading automatique
    this.setupInfiniteScroll()
  }

  disconnect() {
    if (this.observer) {
      this.observer.disconnect()
    }
  }

  setupInfiniteScroll() {
    if (!this.hasLoadMoreButtonTarget) return
    
    // Observer pour détecter quand l'utilisateur arrive près de la fin
    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting && this.hasMoreValue && !this.loadingValue) {
            this.loadMore()
          }
        })
      },
      { 
        root: null, 
        rootMargin: '100px', // Charger quand on est à 100px de l'élément
        threshold: 0 
      }
    )
    
    this.observer.observe(this.loadMoreButtonTarget)
  }

  async loadMore() {
    if (this.loadingValue || !this.hasMoreValue) return
    
    this.loadingValue = true
    this.showLoading()
    
    try {
      const nextPage = this.pageValue + 1
      const url = new URL(this.urlValue, window.location.origin)
      url.searchParams.set('page', nextPage)
      url.searchParams.set('per_page', 20)
      
      const response = await fetch(url, {
        headers: {
          'Accept': 'text/vnd.turbo-stream.html',
          'Turbo-Frame': 'medication-matches'
        }
      })
      
      if (response.ok) {
        const html = await response.text()
        
        // Insérer le contenu
        if (this.hasContentTarget) {
          this.contentTarget.insertAdjacentHTML('beforeend', html)
        }
        
        this.pageValue = nextPage
        
        // Vérifier s'il y a encore des pages
        this.checkHasMore(html)
      } else {
        this.showError('Erreur lors du chargement')
      }
    } catch (error) {
      console.error('Error loading more medications:', error)
      this.showError('Erreur de connexion')
    } finally {
      this.loadingValue = false
      this.hideLoading()
    }
  }

  checkHasMore(html) {
    // Analyser la réponse pour voir s'il y a encore des résultats
    const tempDiv = document.createElement('div')
    tempDiv.innerHTML = html
    
    const items = tempDiv.querySelectorAll('[data-medication-item]')
    this.hasMoreValue = items.length > 0
    
    if (!this.hasMoreValue) {
      this.showEndMessage()
    }
  }

  showLoading() {
    if (this.hasLoadingIndicatorTarget) {
      this.loadingIndicatorTarget.classList.remove('hidden')
    }
    
    if (this.hasLoadMoreButtonTarget) {
      this.loadMoreButtonTarget.disabled = true
      this.loadMoreButtonTarget.textContent = 'Chargement...'
    }
  }

  hideLoading() {
    if (this.hasLoadingIndicatorTarget) {
      this.loadingIndicatorTarget.classList.add('hidden')
    }
    
    if (this.hasLoadMoreButtonTarget) {
      this.loadMoreButtonTarget.disabled = false
      this.loadMoreButtonTarget.textContent = 'Charger plus'
    }
  }

  showEndMessage() {
    if (this.hasLoadMoreButtonTarget) {
      this.loadMoreButtonTarget.style.display = 'none'
    }
    
    // Ajouter un message de fin
    const endMessage = document.createElement('div')
    endMessage.className = 'text-center py-4 text-gray-500'
    endMessage.innerHTML = `
      <p class="text-sm">
        <svg class="inline w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
          <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 13.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"></path>
        </svg>
        Tous les résultats ont été chargés
      </p>
    `
    
    if (this.hasContentTarget) {
      this.contentTarget.appendChild(endMessage)
    }
  }

  showError(message) {
    const errorDiv = document.createElement('div')
    errorDiv.className = 'bg-red-50 border border-red-200 rounded-md p-4 mb-4'
    errorDiv.innerHTML = `
      <div class="flex">
        <div class="flex-shrink-0">
          <svg class="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd" />
          </svg>
        </div>
        <div class="ml-3">
          <p class="text-sm text-red-700">${message}</p>
          <button type="button" 
                  class="mt-2 text-sm text-red-600 underline hover:text-red-800"
                  data-action="click->medication-matches#retry">
            Réessayer
          </button>
        </div>
      </div>
    `
    
    if (this.hasContentTarget) {
      this.contentTarget.appendChild(errorDiv)
    }
  }

  retry() {
    // Supprimer les messages d'erreur
    const errors = this.element.querySelectorAll('.bg-red-50')
    errors.forEach(error => error.remove())
    
    // Réessayer le chargement
    this.loadMore()
  }

  // Action pour le bouton de chargement manuel
  loadMoreManually(event) {
    event.preventDefault()
    this.loadMore()
  }

  // Changer d'onglet (matches/shareable)
  switchTab(event) {
    const tab = event.currentTarget.dataset.tab
    const url = new URL(window.location)
    url.searchParams.set('tab', tab)
    url.searchParams.set('page', 1)
    
    // Recharger la page avec le nouvel onglet
    window.location = url
  }
};
