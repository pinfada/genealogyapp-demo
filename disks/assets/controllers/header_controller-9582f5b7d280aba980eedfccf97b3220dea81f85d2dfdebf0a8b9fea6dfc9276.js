// app/javascript/controllers/header_controller.js
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["dropdown", "mobileMenu"]
  
  connect() {
    // Initialisation - Vérifier que les menus sont fermés au démarrage
    if (this.hasDropdownTarget) {
      this.closeAllDropdowns();
    }
    
    if (this.hasMobileMenuTarget) {
      this.mobileMenuTarget.classList.add('hidden');
    }
    
    // Écouteur pour détecter les clics en dehors des menus
    document.addEventListener('click', this.outsideClickHandler.bind(this));
    
    // Écouteur pour gérer les touches clavier (accessibilité)
    this.element.addEventListener('keydown', this.keydownHandler.bind(this));
  }
  
  disconnect() {
    // Nettoyage des écouteurs d'événements à la déconnexion
    document.removeEventListener('click', this.outsideClickHandler.bind(this));
    this.element.removeEventListener('keydown', this.keydownHandler.bind(this));
  }
  
  // Gestion des clics en dehors du contrôleur
  outsideClickHandler(event) {
    // Ne pas intervenir si le clic est à l'intérieur du contrôleur
    if (this.element.contains(event.target)) {
      return;
    }
    
    // Fermer tous les dropdowns si on clique ailleurs
    this.closeAllDropdowns();
    
    // Fermer le menu mobile si ouvert
    if (this.hasMobileMenuTarget && !this.mobileMenuTarget.classList.contains('hidden')) {
      this.toggleMobileMenu();
    }
  }
  
  // Gestion de l'accessibilité clavier
  keydownHandler(event) {
    // Fermer les menus si on appuie sur Escape
    if (event.key === 'Escape') {
      this.closeAllDropdowns();
      if (this.hasMobileMenuTarget && !this.mobileMenuTarget.classList.contains('hidden')) {
        this.toggleMobileMenu();
      }
    }
  }
  
  // Méthode pour basculer l'affichage du menu mobile
  toggleMobileMenu() {
    if (this.hasMobileMenuTarget) {
      this.mobileMenuTarget.classList.toggle('hidden');
      
      // Gestion de l'attribut aria-expanded pour l'accessibilité
      const mobileButton = this.element.querySelector('[aria-controls="mobile-menu"]');
      if (mobileButton) {
        const isExpanded = !this.mobileMenuTarget.classList.contains('hidden');
        mobileButton.setAttribute('aria-expanded', isExpanded.toString());
      }
    }
  }
  
  // Méthode pour ouvrir/fermer un menu déroulant spécifique
  toggleDropdown(event) {
    if (!this.hasDropdownTarget) return;
    
    // Identifier quel menu doit être basculé (en utilisant l'attribut data-dropdown-id)
    const dropdownId = event.currentTarget.getAttribute('data-dropdown-id');
    const targetDropdown = this.dropdownTargets.find(dropdown => 
      dropdown.getAttribute('data-dropdown-id') === dropdownId
    );
    
    if (!targetDropdown) return;
    
    // Si le menu est déjà ouvert, on le ferme
    if (!targetDropdown.classList.contains('hidden')) {
      targetDropdown.classList.add('hidden');
      event.currentTarget.setAttribute('aria-expanded', 'false');
      return;
    }
    
    // Fermer tous les menus avant d'ouvrir celui qu'on veut
    this.closeAllDropdowns();
    
    // Ouvrir le menu désiré
    targetDropdown.classList.remove('hidden');
    event.currentTarget.setAttribute('aria-expanded', 'true');
    
    // Focus sur le premier élément du menu (accessibilité)
    const firstItem = targetDropdown.querySelector('a, button');
    if (firstItem) {
      firstItem.focus();
    }
  }
  
  // Fermer tous les menus déroulants
  closeAllDropdowns() {
    if (this.hasDropdownTarget) {
      this.dropdownTargets.forEach(dropdown => {
        dropdown.classList.add('hidden');
      });
      
      // Réinitialiser tous les boutons dropdowns
      const dropdownButtons = this.element.querySelectorAll('[aria-expanded]');
      dropdownButtons.forEach(button => {
        button.setAttribute('aria-expanded', 'false');
      });
    }
  }
};
