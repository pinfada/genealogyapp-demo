import { Controller } from "@hotwired/stimulus"
import { chemin } from "chemin"

// Connects to data-controller="funding-page"
export default class extends Controller {
  static targets = [
    "mainGoal",
    "progressBar", 
    "donorsCount",
    "recentDonations",
    "lastUpdate",
    "walletAddress",
    "donationModal",
    "modalTitle", 
    "modalContent",
    "toastContainer",
    "recentDonationsList"
  ]
  
  static values = {
    updateInterval: Number
  }

  connect() {
    console.log("💰 Funding page controller connecté")
    
    // Initialiser les données
    this.initializeData()
    
    // Démarrer les mises à jour temps réel
    this.startRealTimeUpdates()
    
    // Connecter ActionCable - temporairement désactivé
    // this.setupActionCable()
    
    // Charger les dernières donations
    this.loadRecentDonations()
    
    // Animations d'entrée
    this.animateProgressBar()
  }

  disconnect() {
    console.log("💰 Funding page controller déconnecté")
    
    // Nettoyer les timers
    if (this.updateTimer) {
      clearInterval(this.updateTimer)
    }
    
    // Déconnecter ActionCable - temporairement désactivé
    // if (this.cableSubscription) {
    //   this.cableSubscription.unsubscribe()
    // }
  }

  // =============================================================================
  // INITIALISATION
  // =============================================================================

  initializeData() {
    // Récupérer les données depuis window
    this.fundingData = window.fundingData || {}
    this.realTimeMetrics = window.realTimeMetrics || {}
    this.donationWallets = window.donationWallets || []
    this.recentStats = window.recentStats || {}
    
    console.log("📊 Données funding initialisées:", {
      fundingData: this.fundingData,
      wallets: this.donationWallets.length,
      recentStats: this.recentStats
    })
  }

  startRealTimeUpdates() {
    // Mise à jour périodique des métriques
    const interval = this.updateIntervalValue || 30000 // 30 secondes par défaut
    
    this.updateTimer = setInterval(() => {
      this.updateMetrics()
    }, interval)
    
    console.log(`🔄 Mises à jour temps réel démarrées (${interval/1000}s)`)
  }

  setupActionCable() {
    // Temporairement désactivé
    console.log("ActionCable désactivé temporairement")
    /* 
    if (!this.consumer) {
      this.consumer = createConsumer()
    }
    
    this.cableSubscription = this.consumer.subscriptions.create("FundingChannel", {
      connected: () => {
        console.log("🔌 ActionCable connecté au canal funding")
        this.showToast("Connexion temps réel établie", "success")
      },

      disconnected: () => {
        console.log("🔌 ActionCable déconnecté")
        this.showToast("Connexion temps réel perdue", "warning")
      },

      received: (data) => {
        this.handleRealtimeUpdate(data)
      }
    })
    */
  }

  // =============================================================================
  // INTERACTIONS UTILISATEUR
  // =============================================================================

  copyAddress(event) {
    const address = event.currentTarget.dataset.address
    const currency = event.currentTarget.dataset.currency
    
    if (!address) return
    
    // Copier dans le presse-papiers
    navigator.clipboard.writeText(address).then(() => {
      this.showToast(`Adresse ${currency} copiée!`, "success")
      
      // Animation visuelle sur le bouton
      const button = event.currentTarget
      const originalHTML = button.innerHTML
      
      button.innerHTML = `
        <svg class="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
        </svg>
      `
      
      setTimeout(() => {
        button.innerHTML = originalHTML
      }, 2000)
      
    }).catch(err => {
      console.error('Erreur copie presse-papiers:', err)
      this.showToast("Erreur lors de la copie", "error")
    })
  }

  showDonationInstructions(event) {
    console.log("💰 showDonationInstructions appelé")
    
    const currency = event.currentTarget.dataset.currency
    const address = event.currentTarget.dataset.address
    
    console.log("🔍 Données:", { currency, address })
    console.log("🔍 Wallets disponibles:", this.donationWallets)
    
    // Vérifier que les données sont initialisées
    if (!this.donationWallets || this.donationWallets.length === 0) {
      console.error("❌ Aucun wallet disponible")
      this.showToast("Erreur: Aucun wallet configuré", "error")
      return
    }
    
    // Trouver les infos du wallet
    const wallet = this.donationWallets.find(w => w.currency === currency)
    
    console.log("🔍 Wallet trouvé:", wallet)
    
    if (!wallet) {
      console.error(`❌ Wallet ${currency} non trouvé dans:`, this.donationWallets.map(w => w.currency))
      this.showToast(`Wallet ${currency} non trouvé`, "error")
      return
    }
    
    // Vérifier que les targets du modal existent
    if (!this.hasDonationModalTarget) {
      console.error("❌ Modal target non trouvé")
      this.showToast("Erreur: Modal non disponible", "error")
      return
    }
    
    // Construire le contenu du modal
    const modalContent = this.buildDonationInstructionsContent(wallet)
    
    // Mettre à jour le modal
    if (this.hasModalTitleTarget) {
      this.modalTitleTarget.textContent = `Donation ${currency}`
    }
    
    if (this.hasModalContentTarget) {
      this.modalContentTarget.innerHTML = modalContent
    }
    
    console.log("✅ Modal mis à jour, affichage...")
    
    // Afficher le modal
    this.showModal()
  }

  buildDonationInstructionsContent(wallet) {
    return `
      <div class="space-y-4">
        <!-- QR Code -->
        <div class="text-center">
          ${wallet.qr_code_url ? `
            <img src="${wallet.qr_code_url}" 
                 alt="QR Code ${wallet.currency}" 
                 class="w-48 h-48 mx-auto mb-3 border rounded-lg">
          ` : ''}
          <p class="text-sm text-gray-600">Scannez ce QR code avec votre wallet</p>
        </div>
        
        <!-- Adresse -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Adresse de réception ${wallet.currency}
          </label>
          <div class="flex items-center bg-gray-50 rounded-lg p-3">
            <input type="text" 
                   value="${wallet.address}" 
                   readonly 
                   class="flex-1 bg-transparent text-sm font-mono text-gray-700 border-none outline-none">
            <button type="button" 
                    class="ml-2 text-gray-500 hover:text-gray-700 transition-colors"
                    onclick="navigator.clipboard.writeText('${wallet.address}').then(() => this.innerHTML = '✓')">
              📋
            </button>
          </div>
        </div>
        
        <!-- Instructions -->
        <div class="bg-blue-50 rounded-lg p-4">
          <h4 class="font-semibold text-blue-900 mb-2">Instructions:</h4>
          <ol class="list-decimal list-inside text-sm text-blue-800 space-y-1">
            <li>Copiez l'adresse ci-dessus ou scannez le QR code</li>
            <li>Envoyez votre donation depuis votre wallet</li>
            <li>La transaction apparaîtra automatiquement ici</li>
            <li>Confirmation après ${this.getRequiredConfirmations(wallet.currency)} confirmations blockchain</li>
          </ol>
        </div>
        
        <!-- Informations wallet -->
        <div class="text-xs text-gray-500 space-y-1">
          <p>• Total reçu: ${wallet.total_received}€</p>
          <p>• Nombre de donations: ${wallet.donations_count}</p>
          ${wallet.last_donation_at ? `<p>• Dernière donation: ${this.formatDate(wallet.last_donation_at)}</p>` : ''}
        </div>
        
        <!-- Lien explorer -->
        <div class="text-center">
          <a href="${wallet.explorer_url}" 
             target="_blank" 
             class="text-blue-600 hover:text-blue-800 text-sm underline">
            Voir sur l'explorer blockchain →
          </a>
        </div>
      </div>
    `
  }

  getRequiredConfirmations(currency) {
    const confirmations = {
      'BTC': 3,
      'XMR': 10,
      'ETH': 12
    }
    return confirmations[currency] || 6
  }

  showModal() {
    if (this.hasDonationModalTarget) {
      this.donationModalTarget.classList.remove('hidden')
      
      // Animer l'ouverture
      setTimeout(() => {
        const modal = this.donationModalTarget.querySelector('div > div')
        if (modal) {
          modal.style.transform = 'scale(1)'
          modal.style.opacity = '1'
        }
      }, 10)
    }
  }

  closeModal() {
    if (this.hasDonationModalTarget) {
      const modal = this.donationModalTarget.querySelector('div > div')
      if (modal) {
        modal.style.transform = 'scale(0.95)'
        modal.style.opacity = '0'
      }
      
      setTimeout(() => {
        this.donationModalTarget.classList.add('hidden')
      }, 200)
    }
  }

  scrollToWallets() {
    console.log("💰 scrollToWallets appelé")
    
    // Faire défiler vers la section des wallets
    const walletsSection = document.querySelector('.grid.lg\\:grid-cols-2.xl\\:grid-cols-3')
    
    console.log("🔍 walletsSection trouvé:", !!walletsSection)
    
    if (walletsSection) {
      walletsSection.scrollIntoView({ 
        behavior: 'smooth',
        block: 'start'
      })
      
      // Animation d'attention sur les wallets
      this.highlightWallets()
    } else {
      console.error("❌ Section wallets non trouvée")
    }
  }

  highlightWallets() {
    const walletCards = document.querySelectorAll('.grid.lg\\:grid-cols-2.xl\\:grid-cols-3 > div')
    
    walletCards.forEach((card, index) => {
      setTimeout(() => {
        card.style.transform = 'scale(1.02)'
        card.style.boxShadow = '0 10px 25px rgba(59, 130, 246, 0.2)'
        
        setTimeout(() => {
          card.style.transform = 'scale(1)'
          card.style.boxShadow = ''
        }, 500)
      }, index * 100)
    })
  }

  // =============================================================================
  // MISES À JOUR TEMPS RÉEL
  // =============================================================================

  handleRealtimeUpdate(data) {
    console.log("📡 Mise à jour temps réel reçue:", data)
    
    switch (data.type) {
      case 'donation_confirmed':
        this.handleNewDonation(data)
        break
        
      case 'goal_progress_updated':
        this.handleGoalProgressUpdate(data)
        break
        
      case 'metrics_updated':
        this.handleMetricsUpdate(data)
        break
        
      case 'goal_reached':
        this.handleGoalReached(data)
        break
        
      default:
        console.log("Type de mise à jour inconnu:", data.type)
    }
  }

  handleNewDonation(data) {
    // Mise à jour des compteurs
    this.updateDonationCounters(data)
    
    // Afficher notification
    this.showToast(
      `Nouvelle donation ${data.currency}: ${data.amount_fiat}€`,
      "success",
      5000
    )
    
    // Ajouter à la liste des donations récentes
    this.addRecentDonation(data)
    
    // Animation celebration si gros montant
    if (data.amount_fiat > 100) {
      this.celebrateAnimation()
    }
  }

  handleGoalProgressUpdate(data) {
    // Mettre à jour la barre de progression
    this.updateProgressBar(data.progress_percentage)
    
    // Mettre à jour les montants
    if (this.hasMainGoalTarget) {
      const currentAmountElement = this.mainGoalTarget.querySelector('[data-current-amount]')
      if (currentAmountElement) {
        this.animateNumberChange(currentAmountElement, data.current_amount)
      }
    }
  }

  handleMetricsUpdate(data) {
    // Rafraîchir les métriques générales
    this.updateAllMetrics()
  }

  handleGoalReached(data) {
    // Grande célébration!
    this.showToast(
      `🎉 Objectif "${data.goal_name}" atteint! Merci à tous les donateurs!`,
      "success",
      10000
    )
    
    // Animation de célébration
    this.celebrateGoalReached()
  }

  updateMetrics() {
    // Fetch des nouvelles métriques via API
    fetch(chemin('/funding/api_data'), {
      headers: {
        'Accept': 'application/json'
      }
    })
    .then(response => response.json())
    .then(data => {
      this.updateUIWithNewData(data)
    })
    .catch(error => {
      console.error('Erreur mise à jour métriques:', error)
    })
  }

  updateUIWithNewData(data) {
    // Mettre à jour les targets avec les nouvelles données
    if (data.donations && this.hasRecentDonationsTarget) {
      this.animateNumberChange(this.recentDonationsTarget, data.donations.recent_count)
    }
    
    if (data.goal && this.hasProgressBarTarget) {
      this.updateProgressBar(data.goal.progress_percentage)
    }
    
    // Mettre à jour le timestamp
    if (this.hasLastUpdateTarget) {
      this.lastUpdateTarget.textContent = "À l'instant"
    }
  }

  updateProgressBar(percentage) {
    if (!this.hasProgressBarTarget) return
    
    const clampedPercentage = Math.min(Math.max(percentage, 0), 100)
    
    // Animation fluide
    this.progressBarTarget.style.transition = 'width 1s ease-out'
    this.progressBarTarget.style.width = `${clampedPercentage}%`
  }

  updateDonationCounters(donationData) {
    // Incrémenter les compteurs existants
    if (this.hasRecentDonationsTarget) {
      const current = parseInt(this.recentDonationsTarget.textContent) || 0
      this.animateNumberChange(this.recentDonationsTarget, current + 1)
    }
  }

  // =============================================================================
  // ANIMATIONS ET EFFETS VISUELS
  // =============================================================================

  animateProgressBar() {
    if (!this.hasProgressBarTarget) return
    
    // Animation d'entrée de la barre de progression
    const currentWidth = this.progressBarTarget.style.width || '0%'
    this.progressBarTarget.style.width = '0%'
    
    setTimeout(() => {
      this.progressBarTarget.style.transition = 'width 2s ease-out'
      this.progressBarTarget.style.width = currentWidth
    }, 500)
  }

  animateNumberChange(element, newValue) {
    const currentValue = parseInt(element.textContent) || 0
    const difference = newValue - currentValue
    const steps = 30
    const stepSize = difference / steps
    const stepDelay = 50
    
    let currentStep = 0
    const interval = setInterval(() => {
      currentStep++
      const nextValue = Math.round(currentValue + (stepSize * currentStep))
      element.textContent = nextValue
      
      if (currentStep >= steps) {
        clearInterval(interval)
        element.textContent = newValue
      }
    }, stepDelay)
  }

  celebrateAnimation() {
    // Animation de célébration pour grosses donations
    this.createConfetti()
    
    // Pulse animation sur la barre de progression
    if (this.hasProgressBarTarget) {
      this.progressBarTarget.classList.add('animate-pulse')
      setTimeout(() => {
        this.progressBarTarget.classList.remove('animate-pulse')
      }, 2000)
    }
  }

  celebrateGoalReached() {
    // Animation majeure pour objectif atteint
    this.createConfetti(100)
    
    // Animation sur toute la section principale
    if (this.hasMainGoalTarget) {
      this.mainGoalTarget.style.transform = 'scale(1.02)'
      this.mainGoalTarget.style.transition = 'transform 0.5s ease-out'
      
      setTimeout(() => {
        this.mainGoalTarget.style.transform = 'scale(1)'
      }, 1000)
    }
  }

  createConfetti(count = 50) {
    // Créer des confettis animés
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        this.createSingleConfetti()
      }, i * 10)
    }
  }

  createSingleConfetti() {
    const confetti = document.createElement('div')
    confetti.style.position = 'fixed'
    confetti.style.width = '8px'
    confetti.style.height = '8px'
    confetti.style.backgroundColor = this.getRandomColor()
    confetti.style.left = Math.random() * window.innerWidth + 'px'
    confetti.style.top = '-10px'
    confetti.style.borderRadius = '50%'
    confetti.style.pointerEvents = 'none'
    confetti.style.zIndex = '9999'
    
    document.body.appendChild(confetti)
    
    // Animation de chute
    confetti.animate([
      { transform: 'translateY(0px) rotate(0deg)', opacity: 1 },
      { transform: `translateY(${window.innerHeight + 100}px) rotate(360deg)`, opacity: 0 }
    ], {
      duration: 2000 + Math.random() * 1000,
      easing: 'ease-in'
    }).onfinish = () => {
      confetti.remove()
    }
  }

  getRandomColor() {
    const colors = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4']
    return colors[Math.floor(Math.random() * colors.length)]
  }

  // =============================================================================
  // SYSTÈME DE NOTIFICATIONS (TOASTS)
  // =============================================================================

  showToast(message, type = "info", duration = 3000) {
    if (!this.hasToastContainerTarget) return
    
    const toast = this.createToast(message, type)
    this.toastContainerTarget.appendChild(toast)
    
    // Animation d'entrée
    setTimeout(() => {
      toast.style.transform = 'translateX(0)'
      toast.style.opacity = '1'
    }, 10)
    
    // Suppression automatique
    setTimeout(() => {
      this.removeToast(toast)
    }, duration)
  }

  createToast(message, type) {
    const toast = document.createElement('div')
    const bgColor = {
      success: 'bg-green-500',
      error: 'bg-red-500', 
      warning: 'bg-yellow-500',
      info: 'bg-blue-500'
    }[type] || 'bg-blue-500'
    
    toast.className = `${bgColor} text-white px-4 py-3 rounded-lg shadow-lg transform translate-x-full opacity-0 transition-all duration-300 flex items-center space-x-2`
    
    const icon = {
      success: '✅',
      error: '❌',
      warning: '⚠️', 
      info: 'ℹ️'
    }[type] || 'ℹ️'
    
    toast.innerHTML = `
      <span>${icon}</span>
      <span>${message}</span>
      <button type="button" class="ml-2 text-white hover:text-gray-200" onclick="this.parentElement.remove()">
        ×
      </button>
    `
    
    return toast
  }

  removeToast(toast) {
    toast.style.transform = 'translateX(full)'
    toast.style.opacity = '0'
    
    setTimeout(() => {
      if (toast.parentElement) {
        toast.remove()
      }
    }, 300)
  }

  // =============================================================================
  // CHARGEMENT DES DONATIONS RÉCENTES
  // =============================================================================

  loadRecentDonations() {
    if (!this.hasRecentDonationsListTarget) return
    
    fetch(chemin('/funding/api_data?include=recent_donations'), {
      headers: {
        'Accept': 'application/json'
      }
    })
    .then(response => response.json())
    .then(data => {
      this.renderRecentDonations(data.recent_donations || [])
    })
    .catch(error => {
      console.error('Erreur chargement donations récentes:', error)
      this.renderRecentDonationsError()
    })
  }

  renderRecentDonations(donations) {
    const container = this.recentDonationsListTarget.querySelector('#donations-feed')
    
    if (!donations.length) {
      container.innerHTML = `
        <div class="text-center text-gray-500 py-8">
          <p>Aucune donation récente pour le moment.</p>
          <p class="text-sm">Soyez le premier à soutenir le projet! 🚀</p>
        </div>
      `
      return
    }
    
    container.innerHTML = donations.map(donation => `
      <div class="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
        <div class="flex items-center space-x-3">
          <div class="w-10 h-10 rounded-full bg-gradient-to-r from-green-400 to-blue-500 flex items-center justify-center text-white font-bold text-sm">
            ${donation.currency}
          </div>
          <div>
            <div class="font-semibold text-gray-900">${donation.amount_fiat}€</div>
            <div class="text-sm text-gray-600">${this.formatDate(donation.created_at)}</div>
          </div>
        </div>
        <div class="text-right">
          <div class="text-sm font-mono text-gray-500">
            ${donation.anonymous_hash}
          </div>
          <div class="flex items-center text-xs text-green-600">
            <span class="w-2 h-2 rounded-full bg-green-500 mr-1"></span>
            Confirmé
          </div>
        </div>
      </div>
    `).join('')
  }

  renderRecentDonationsError() {
    const container = this.recentDonationsListTarget.querySelector('#donations-feed')
    container.innerHTML = `
      <div class="text-center text-red-500 py-8">
        <p>Erreur lors du chargement des donations récentes.</p>
        <button type="button" 
                class="mt-2 text-blue-600 hover:text-blue-800 text-sm underline"
                onclick="this.closest('[data-controller]').controller.loadRecentDonations()">
          Réessayer
        </button>
      </div>
    `
  }

  addRecentDonation(donationData) {
    const container = this.recentDonationsListTarget?.querySelector('#donations-feed')
    if (!container) return
    
    // Créer le nouvel élément
    const newDonation = document.createElement('div')
    newDonation.className = 'flex items-center justify-between p-4 bg-green-50 rounded-lg border border-green-200'
    newDonation.innerHTML = `
      <div class="flex items-center space-x-3">
        <div class="w-10 h-10 rounded-full bg-gradient-to-r from-green-400 to-blue-500 flex items-center justify-center text-white font-bold text-sm">
          ${donationData.currency}
        </div>
        <div>
          <div class="font-semibold text-gray-900">${donationData.amount_fiat}€</div>
          <div class="text-sm text-gray-600">À l'instant</div>
        </div>
      </div>
      <div class="text-right">
        <div class="text-sm font-mono text-gray-500">
          ${donationData.anonymous_hash}
        </div>
        <div class="flex items-center text-xs text-green-600">
          <span class="w-2 h-2 rounded-full bg-green-500 mr-1"></span>
          Nouvelle!
        </div>
      </div>
    `
    
    // Ajouter au début de la liste
    container.insertBefore(newDonation, container.firstChild)
    
    // Animation d'apparition
    newDonation.style.transform = 'scale(0.95)'
    newDonation.style.opacity = '0'
    
    setTimeout(() => {
      newDonation.style.transform = 'scale(1)'
      newDonation.style.opacity = '1'
      newDonation.style.transition = 'all 0.3s ease-out'
    }, 10)
    
    // Supprimer le style spécial après quelques secondes
    setTimeout(() => {
      newDonation.className = newDonation.className.replace('bg-green-50 border-green-200', 'bg-gray-50')
    }, 5000)
    
    // Limiter à 10 donations affichées
    const donations = container.children
    if (donations.length > 10) {
      donations[donations.length - 1].remove()
    }
  }

  // =============================================================================
  // UTILITAIRES
  // =============================================================================

  formatDate(dateString) {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now - date
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)
    
    if (diffMins < 1) return "À l'instant"
    if (diffMins < 60) return `Il y a ${diffMins}min`
    if (diffHours < 24) return `Il y a ${diffHours}h`
    if (diffDays < 7) return `Il y a ${diffDays}j`
    
    return date.toLocaleDateString('fr-FR', { 
      day: 'numeric', 
      month: 'short',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
    })
  }

  // Gestionnaires d'événements clavier
  onKeydown(event) {
    if (event.key === 'Escape' && this.hasDonationModalTarget) {
      event.preventDefault()
      this.closeModal()
    }
  }

  // Fermer le modal en cliquant en dehors
  onModalBackdropClick(event) {
    if (event.target === event.currentTarget) {
      this.closeModal()
    }
  }
};
