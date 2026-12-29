// app/javascript/controllers/grafana_controller.js

import { Controller } from "@hotwired/stimulus"

/**
 * Grafana Dashboard Controller
 * 
 * Ce contrôleur gère l'interaction avec les tableaux de bord Grafana intégrés,
 * notamment le redimensionnement, la gestion des périodes, le thème et le rafraîchissement.
 * 
 * @author Équipe GenealogyApp
 * @version 2.0
 */
export default class extends Controller {
  static targets = [
    "iframe", 
    "timeRangeSelector", 
    "themeToggle", 
    "refreshButton",
    "fullscreenButton",
    "loadingIndicator",
    "errorDisplay",
    "dashboardContainer"
  ]
  
  static values = {
    dashboardUrl: String,
    theme: { type: String, default: "light" },
    from: { type: String, default: "now-6h" },
    to: { type: String, default: "now" },
    refreshInterval: { type: Number, default: 0 }, // 0 = pas de rafraîchissement auto
    fullscreen: { type: Boolean, default: false },
    autoResize: { type: Boolean, default: true }
  }
  
  static classes = ["loading", "error", "fullscreen"]

  /**
   * Initialise le contrôleur lors de la connexion à l'élément DOM
   */
  connect() {
    this.initializeValues()
    this.setupEventListeners()
    this.updateDashboardUrl()
    
    // Appliquer l'auto-redimensionnement si activé
    if (this.autoResizeValue) {
      this.setupResizeObserver()
    }
    
    // Configurer le rafraîchissement automatique si un intervalle est défini
    this.setupAutoRefresh()
  }
  
  /**
   * Nettoie les ressources lors de la déconnexion
   */
  disconnect() {
    window.removeEventListener('resize', this.boundResizeHandler)
    
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer)
    }
    
    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
    }
    
    // Quitter le mode plein écran si actif
    if (this.fullscreenValue && document.fullscreenElement) {
      document.exitFullscreen()
    }
  }
  
  /**
   * Initialise les valeurs du contrôleur en respectant les préférences utilisateur
   */
  initializeValues() {
    // Récupérer les préférences stockées dans localStorage si disponibles
    const storedTheme = localStorage.getItem('grafana_theme')
    if (storedTheme) {
      this.themeValue = storedTheme
    }
    
    const storedTimeRange = localStorage.getItem('grafana_time_range')
    if (storedTimeRange) {
      const [from, to] = storedTimeRange.split('|')
      this.fromValue = from
      this.toValue = to
    }
    
    // Créer un gestionnaire d'événement lié pour le redimensionnement
    this.boundResizeHandler = this.resizeIframe.bind(this)
  }
  
  /**
   * Configure les écouteurs d'événements
   */
  setupEventListeners() {
    window.addEventListener('resize', this.boundResizeHandler)
    
    // Écouter les messages de l'iframe Grafana
    window.addEventListener('message', this.handleIframeMessage.bind(this))
    
    // Écouter les changements de mode plein écran du navigateur
    document.addEventListener('fullscreenchange', this.handleFullscreenChange.bind(this))
  }
  
  /**
   * Configure l'observateur de redimensionnement pour ajuster automatiquement 
   * la taille de l'iframe en fonction de son conteneur
   */
  setupResizeObserver() {
    if (window.ResizeObserver && this.hasDashboardContainerTarget) {
      this.resizeObserver = new ResizeObserver(entries => {
        this.resizeIframe()
      })
      
      this.resizeObserver.observe(this.dashboardContainerTarget)
    }
  }
  
  /**
   * Configure le rafraîchissement automatique du tableau de bord
   */
  setupAutoRefresh() {
    if (this.refreshIntervalValue > 0) {
      this.refreshTimer = setInterval(() => {
        this.refreshDashboard()
      }, this.refreshIntervalValue * 1000)
    }
  }
  
  /**
   * Gère les messages reçus de l'iframe Grafana
   * @param {MessageEvent} event - L'événement de message
   */
  handleIframeMessage(event) {
    // Vérifier l'origine du message pour des raisons de sécurité
    const grafanaUrl = new URL(this.dashboardUrlValue).origin
    if (event.origin !== grafanaUrl) return
    
    // Traiter le message selon son type
    if (event.data && event.data.type) {
      switch (event.data.type) {
        case 'dashboard-loaded':
          this.handleDashboardLoaded()
          break
        case 'dashboard-error':
          this.handleDashboardError(event.data.error)
          break
        case 'time-range-changed':
          this.handleTimeRangeChanged(event.data.from, event.data.to)
          break
      }
    }
  }
  
  /**
   * Gère l'événement de changement de mode plein écran du navigateur
   */
  handleFullscreenChange() {
    if (!document.fullscreenElement && this.fullscreenValue) {
      // Si on quitte le plein écran mais que notre valeur indique toujours plein écran
      this.fullscreenValue = false
      this.dashboardContainerTarget.classList.remove(this.fullscreenClass)
    }
  }
  
  /**
   * Appelé lorsque le tableau de bord est chargé avec succès
   */
  handleDashboardLoaded() {
    if (this.hasLoadingIndicatorTarget) {
      this.loadingIndicatorTarget.classList.remove(this.loadingClass)
    }
    
    if (this.hasErrorDisplayTarget) {
      this.errorDisplayTarget.textContent = ''
      this.errorDisplayTarget.classList.remove(this.errorClass)
    }
  }
  
  /**
   * Appelé en cas d'erreur lors du chargement du tableau de bord
   * @param {string} errorMessage - Le message d'erreur
   */
  handleDashboardError(errorMessage) {
    if (this.hasLoadingIndicatorTarget) {
      this.loadingIndicatorTarget.classList.remove(this.loadingClass)
    }
    
    if (this.hasErrorDisplayTarget) {
      this.errorDisplayTarget.textContent = `Erreur : ${errorMessage}`
      this.errorDisplayTarget.classList.add(this.errorClass)
    }
    
    // Essayer de recharger après un délai si c'est une erreur temporaire
    setTimeout(() => this.refreshDashboard(), 30000)
  }
  
  /**
   * Appelé lorsque l'utilisateur change la plage de temps dans Grafana
   * @param {string} from - Début de la plage
   * @param {string} to - Fin de la plage
   */
  handleTimeRangeChanged(from, to) {
    // Mettre à jour nos valeurs pour rester synchronisés
    this.fromValue = from
    this.toValue = to
    
    // Stocker dans localStorage pour la persistance
    localStorage.setItem('grafana_time_range', `${from}|${to}`)
    
    // Mettre à jour le sélecteur de plage de temps si présent
    if (this.hasTimeRangeSelectorTarget) {
      // Trouver l'option correspondante ou sélectionner "custom"
      const mappedValue = this.findTimeRangeOption(from, to)
      this.timeRangeSelectorTarget.value = mappedValue
    }
  }
  
  /**
   * Trouve l'option de plage de temps correspondant aux valeurs from/to
   * @param {string} from - Début de la plage
   * @param {string} to - Fin de la plage
   * @returns {string} - L'identifiant de l'option
   */
  findTimeRangeOption(from, to) {
    if (from === 'now-6h' && to === 'now') return 'last6h'
    if (from === 'now/d' && to === 'now') return 'today'
    if (from === 'now-1d/d' && to === 'now-1d/d') return 'yesterday'
    if (from === 'now-7d' && to === 'now') return 'last7d'
    if (from === 'now-30d' && to === 'now') return 'last30d'
    if (from === 'now-90d' && to === 'now') return 'last90d'
    if (from === 'now-6M' && to === 'now') return 'last6M'
    if (from === 'now-1y' && to === 'now') return 'last1y'
    return 'custom'
  }
  
  // Actions Stimulus
  
  /**
   * Redimensionne l'iframe pour qu'il s'adapte à son conteneur
   */
  resizeIframe() {
    if (this.hasIframeTarget) {
      const containerHeight = this.fullscreenValue 
        ? window.innerHeight 
        : this.dashboardContainerTarget?.offsetHeight || this.element.offsetHeight
      
      // Appliquer une hauteur minimale
      const height = Math.max(containerHeight, 300)
      this.iframeTarget.style.height = `${height}px`
    }
  }
  
  /**
   * Met à jour la plage de temps du tableau de bord
   * @param {Event} event - L'événement de changement
   */
  updateTimeRange(event) {
    const selectedRange = event.target.value
    
    switch(selectedRange) {
      case "last6h":
        this.fromValue = "now-6h"
        this.toValue = "now"
        break
      case "today":
        this.fromValue = "now/d"
        this.toValue = "now"
        break
      case "yesterday":
        this.fromValue = "now-1d/d"
        this.toValue = "now-1d/d"
        break
      case "last7d":
        this.fromValue = "now-7d"
        this.toValue = "now"
        break
      case "last30d":
        this.fromValue = "now-30d"
        this.toValue = "now"
        break
      case "last90d":
        this.fromValue = "now-90d"
        this.toValue = "now"
        break
      case "last6M":
        this.fromValue = "now-6M"
        this.toValue = "now"
        break
      case "last1y":
        this.fromValue = "now-1y"
        this.toValue = "now"
        break
      case "custom":
        // Pour une plage personnalisée, on pourrait ouvrir un modal ou un datepicker
        this.openCustomDatePicker()
        return // On sort pour empêcher la mise à jour immédiate
    }
    
    // Stocker dans localStorage pour persistance
    localStorage.setItem('grafana_time_range', `${this.fromValue}|${this.toValue}`)
    
    this.updateDashboardUrl()
  }
  
  /**
   * Ouvre un sélecteur de date personnalisé
   * (cette fonction serait à implémenter avec un datepicker JS)
   */
  openCustomDatePicker() {
    console.log("Sélecteur de date personnalisé non implémenté")
    // Implémentation avec un datepicker comme flatpickr ou daterangepicker
  }
  
  /**
   * Bascule entre le thème clair et sombre
   */
  toggleTheme() {
    this.themeValue = this.themeValue === "light" ? "dark" : "light"
    
    // Stocker dans localStorage pour persistance
    localStorage.setItem('grafana_theme', this.themeValue)
    
    this.updateDashboardUrl()
  }
  
  /**
   * Rafraîchit le tableau de bord
   */
  refreshDashboard() {
    if (this.hasLoadingIndicatorTarget) {
      this.loadingIndicatorTarget.classList.add(this.loadingClass)
    }
    
    if (this.hasIframeTarget) {
      this.iframeTarget.src = this.buildDashboardUrl()
    }
  }
  
  /**
   * Bascule le mode plein écran
   */
  toggleFullscreen() {
    this.fullscreenValue = !this.fullscreenValue
    
    if (this.fullscreenValue) {
      // Activer le mode plein écran
      if (this.hasDashboardContainerTarget) {
        this.dashboardContainerTarget.classList.add(this.fullscreenClass)
        
        // Utiliser l'API Fullscreen si disponible
        if (this.dashboardContainerTarget.requestFullscreen) {
          this.dashboardContainerTarget.requestFullscreen()
        }
      }
    } else {
      // Désactiver le mode plein écran
      if (this.hasDashboardContainerTarget) {
        this.dashboardContainerTarget.classList.remove(this.fullscreenClass)
        
        // Quitter le mode plein écran si actif
        if (document.fullscreenElement) {
          document.exitFullscreen()
        }
      }
    }
    
    // Redimensionner l'iframe après un court délai pour s'adapter
    setTimeout(() => this.resizeIframe(), 100)
  }
  
  /**
   * Met à jour l'URL du tableau de bord avec les valeurs actuelles
   */
  updateDashboardUrl() {
    if (this.hasIframeTarget) {
      if (this.hasLoadingIndicatorTarget) {
        this.loadingIndicatorTarget.classList.add(this.loadingClass)
      }
      
      this.iframeTarget.src = this.buildDashboardUrl()
    }
  }
  
  /**
   * Construit l'URL complète du tableau de bord
   * @returns {string} L'URL du tableau de bord
   */
  buildDashboardUrl() {
    let url = this.dashboardUrlValue
    
    // Ajouter les paramètres s'ils ne sont pas déjà dans l'URL
    if (!url.includes('?')) {
      url += '?'
    } else if (!url.endsWith('&')) {
      url += '&'
    }
    
    url += `from=${encodeURIComponent(this.fromValue)}&to=${encodeURIComponent(this.toValue)}&theme=${this.themeValue}`
    
    // Ajouter le paramètre de rafraîchissement si défini
    if (this.refreshIntervalValue > 0) {
      url += `&refresh=${this.refreshIntervalValue}s`
    }
    
    return url
  }
};
