// app/javascript/controllers/dropdown_controller.js
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["menu"]
  
  connect() {
    // Lier les gestionnaires d'événements avec une référence permanente pour le nettoyage
    this.boundOutsideClickHandler = this.outsideClickHandler.bind(this);
    this.boundKeydownHandler = this.keydownHandler.bind(this);
    
    // Fermer le menu au clic en dehors
    document.addEventListener('click', this.boundOutsideClickHandler);
    
    // Fermer le menu lors d'appui sur Échap
    document.addEventListener('keydown', this.boundKeydownHandler);
  }
  
  disconnect() {
    // Nettoyage des écouteurs d'événements à la déconnexion
    document.removeEventListener('click', this.boundOutsideClickHandler);
    document.removeEventListener('keydown', this.boundKeydownHandler);
  }
  
  toggle(event) {
    // Empêcher la propagation pour éviter que l'event.listener document ne se déclenche immédiatement
    event.stopPropagation();
    
    // Basculer l'affichage du menu
    this.menuTarget.classList.toggle('hidden');
    
    // Mettre à jour l'attribut aria-expanded pour l'accessibilité
    const button = event.currentTarget;
    const isExpanded = !this.menuTarget.classList.contains('hidden');
    button.setAttribute('aria-expanded', isExpanded.toString());
    
    // Si le menu est ouvert, mettre le focus sur le premier élément
    if (isExpanded) {
      const firstItem = this.menuTarget.querySelector('a, button');
      if (firstItem) {
        firstItem.focus();
      }
    }
  }

  hide(event) {
    if (!this.element.contains(event.target) && this.hasMenuTarget) {
      this.menuTarget.classList.add('hidden');
      
      // Mettre à jour aria-expanded
      const button = this.element.querySelector('[aria-expanded]');
      if (button) {
        button.setAttribute('aria-expanded', 'false');
      }
    }
  }
  
  // Fermer le dropdown si on clique en dehors
  outsideClickHandler(event) {
    // Vérifier que nous avons une cible de menu valide
    if (!this.hasMenuTarget) return;
    
    // Ne pas réagir si on clique sur l'élément lui-même
    if (this.element.contains(event.target)) {
      return;
    }
    
    // Fermer le menu s'il est ouvert
    if (!this.menuTarget.classList.contains('hidden')) {
      this.closeMenu();
    }
  }
  
  // Gestion des touches clavier pour l'accessibilité
  keydownHandler(event) {
    // Fermer le menu si la touche Échap est pressée
    if (event.key === 'Escape' && this.hasMenuTarget && !this.menuTarget.classList.contains('hidden')) {
      this.closeMenu();
    }
  }
  
  // Méthode d'assistance pour fermer le menu et mettre à jour l'état
  closeMenu() {
    if (!this.hasMenuTarget) return;
    
    this.menuTarget.classList.add('hidden');
    
    // Mettre à jour aria-expanded
    const button = this.element.querySelector('[aria-expanded]');
    if (button) {
      button.setAttribute('aria-expanded', 'false');
      button.focus(); // Remettre le focus sur le bouton
    }
  }
};
