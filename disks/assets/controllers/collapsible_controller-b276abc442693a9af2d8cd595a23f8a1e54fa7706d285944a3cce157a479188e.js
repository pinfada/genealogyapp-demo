import { Controller } from "@hotwired/stimulus"

// Connects to data-controller="collapsible"
export default class extends Controller {
  static targets = ["content", "trigger", "icon"]
  static classes = ["expanded", "collapsed"]
  static values = {
    expanded: { type: Boolean, default: false },
    duration: { type: Number, default: 300 },
    saveState: { type: Boolean, default: false },
    storageKey: String
  }

  connect() {
    // Initialiser l'état
    if (this.saveStateValue && this.storageKeyValue) {
      const savedState = localStorage.getItem(this.storageKeyValue)
      if (savedState !== null) {
        this.expandedValue = savedState === 'true'
      }
    }

    // Appliquer l'état initial
    this.updateDisplay(false) // sans animation au démarrage

    // Ajouter les listeners sur les triggers
    this.triggerTargets.forEach(trigger => {
      trigger.addEventListener('click', this.toggle.bind(this))
    })
  }

  disconnect() {
    // Nettoyer les event listeners
    this.triggerTargets.forEach(trigger => {
      trigger.removeEventListener('click', this.toggle.bind(this))
    })
  }

  toggle(event) {
    if (event) {
      event.preventDefault()
      event.stopPropagation()
    }
    
    this.expandedValue = !this.expandedValue
    this.updateDisplay(true)
    
    // Sauvegarder l'état si demandé
    if (this.saveStateValue && this.storageKeyValue) {
      localStorage.setItem(this.storageKeyValue, this.expandedValue.toString())
    }

    // Dispatcher un événement personnalisé
    this.dispatch('toggled', {
      detail: { 
        expanded: this.expandedValue,
        element: this.element 
      }
    })
  }

  expand() {
    if (!this.expandedValue) {
      this.expandedValue = true
      this.updateDisplay(true)
    }
  }

  collapse() {
    if (this.expandedValue) {
      this.expandedValue = false
      this.updateDisplay(true)
    }
  }

  expandedValueChanged() {
    this.updateDisplay(true)
  }

  updateDisplay(animate = true) {
    const content = this.hasContentTarget ? this.contentTarget : null
    
    if (!content) return

    if (animate && this.durationValue > 0) {
      this.animateToggle(content)
    } else {
      this.setDisplayState(content)
    }

    this.updateClasses()
    this.updateIcons()
    this.updateAriaAttributes()
  }

  animateToggle(content) {
    // Mesurer la hauteur du contenu
    if (this.expandedValue) {
      // Expansion
      content.style.height = '0px'
      content.style.overflow = 'hidden'
      content.style.display = 'block'
      
      // Forcer un reflow pour que la hauteur 0 soit appliquée
      content.offsetHeight

      const targetHeight = content.scrollHeight + 'px'
      
      content.style.transition = `height ${this.durationValue}ms ease-out`
      content.style.height = targetHeight

      // Nettoyer après l'animation
      setTimeout(() => {
        content.style.height = ''
        content.style.overflow = ''
        content.style.transition = ''
      }, this.durationValue)

    } else {
      // Collapse
      const currentHeight = content.scrollHeight + 'px'
      content.style.height = currentHeight
      content.style.overflow = 'hidden'
      content.style.transition = `height ${this.durationValue}ms ease-out`
      
      // Forcer un reflow
      content.offsetHeight
      
      content.style.height = '0px'

      // Masquer après l'animation
      setTimeout(() => {
        content.style.display = 'none'
        content.style.height = ''
        content.style.overflow = ''
        content.style.transition = ''
      }, this.durationValue)
    }
  }

  setDisplayState(content) {
    if (this.expandedValue) {
      content.style.display = 'block'
      content.style.height = ''
      content.style.overflow = ''
    } else {
      content.style.display = 'none'
    }
  }

  updateClasses() {
    if (this.hasExpandedClass && this.hasCollapsedClass) {
      if (this.expandedValue) {
        this.element.classList.add(this.expandedClass)
        this.element.classList.remove(this.collapsedClass)
      } else {
        this.element.classList.remove(this.expandedClass)
        this.element.classList.add(this.collapsedClass)
      }
    }

    // Mettre à jour les classes sur les triggers
    this.triggerTargets.forEach(trigger => {
      trigger.classList.toggle('expanded', this.expandedValue)
      trigger.classList.toggle('collapsed', !this.expandedValue)
    })
  }

  updateIcons() {
    this.iconTargets.forEach(icon => {
      if (this.expandedValue) {
        // Icône pour réduire (généralement une flèche vers le haut ou un minus)
        this.rotateIcon(icon, 180)
      } else {
        // Icône pour agrandir (généralement une flèche vers le bas ou un plus)
        this.rotateIcon(icon, 0)
      }
    })
  }

  rotateIcon(icon, degrees) {
    icon.style.transition = `transform ${this.durationValue}ms ease-out`
    icon.style.transform = `rotate(${degrees}deg)`
  }

  updateAriaAttributes() {
    // Mettre à jour les attributs ARIA pour l'accessibilité
    this.triggerTargets.forEach(trigger => {
      trigger.setAttribute('aria-expanded', this.expandedValue.toString())
    })

    if (this.hasContentTarget) {
      this.contentTarget.setAttribute('aria-hidden', (!this.expandedValue).toString())
    }
  }

  // Actions publiques pour être appelées depuis d'autres contrôleurs
  show() {
    this.expand()
  }

  hide() {
    this.collapse()
  }

  // Méthode utilitaire pour basculer programmatiquement
  toggleProgrammatically() {
    this.toggle()
  }
};
