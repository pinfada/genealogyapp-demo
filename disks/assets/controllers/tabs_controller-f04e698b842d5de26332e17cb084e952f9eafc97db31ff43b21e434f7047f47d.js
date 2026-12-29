// app/javascript/controllers/tabs_controller.js
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["tab", "panel"]
  
  connect() {
    // S'assurer qu'au moins un onglet est actif au chargement
    if (this.tabTargets.length > 0 && this.panelTargets.length > 0) {
      this.activate(this.tabTargets[0])
    }
  }
  
  change(event) {
    event.preventDefault()
    this.activate(event.currentTarget)
  }
  
  activate(tab) {
    // Réinitialiser tous les onglets
    this.tabTargets.forEach(tabElement => {
      tabElement.classList.remove("border-indigo-500", "text-indigo-600")
      tabElement.classList.add("border-transparent", "text-gray-500", "hover:text-gray-700", "hover:border-gray-300")
    })
    
    // Activer l'onglet courant
    tab.classList.remove("border-transparent", "text-gray-500", "hover:text-gray-700", "hover:border-gray-300")
    tab.classList.add("border-indigo-500", "text-indigo-600")
    
    // Cacher tous les panneaux
    this.panelTargets.forEach(panel => {
      panel.classList.add("hidden")
    })
    
    // Afficher le panneau correspondant à l'onglet sélectionné
    const tabId = tab.getAttribute("data-tab")
    const panel = this.panelTargets.find(p => p.id === `${tabId}-tab`)
    
    if (panel) {
      panel.classList.remove("hidden")
    }
  }
  
  // Permet de changer d'onglet par programmation
  switchTo(tabId) {
    const tab = this.tabTargets.find(t => t.getAttribute("data-tab") === tabId)
    if (tab) {
      this.activate(tab)
    }
  }
  
  // Permet de récupérer l'onglet actif
  get activeTabId() {
    const activeTab = this.tabTargets.find(tab => 
      tab.classList.contains("border-indigo-500")
    )
    return activeTab ? activeTab.getAttribute("data-tab") : null
  }
  
  // Sauvegarder l'onglet actif dans sessionStorage
  saveState() {
    const activeTabId = this.activeTabId
    if (activeTabId) {
      sessionStorage.setItem(`tabs-${this.identifier}`, activeTabId)
    }
  }
  
  // Restaurer l'état précédent
  restoreState() {
    const savedTabId = sessionStorage.getItem(`tabs-${this.identifier}`)
    if (savedTabId) {
      this.switchTo(savedTabId)
    }
  }
};
