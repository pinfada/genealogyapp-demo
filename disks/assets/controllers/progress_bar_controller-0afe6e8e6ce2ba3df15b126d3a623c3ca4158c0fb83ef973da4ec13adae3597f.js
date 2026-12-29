// app/javascript/controllers/progress_bar_controller.js
// Contrôleur Stimulus pour gérer les barres de progression sans inline styles (CSP compatible)

import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static values = { 
    width: Number
  }

  connect() {
    // Appliquer la largeur initiale
    this.updateWidth()
  }

  widthValueChanged() {
    this.updateWidth()
  }

  updateWidth() {
    // Créer et appliquer une classe CSS dynamique compatible CSP
    const widthPercentage = Math.max(0, Math.min(100, this.widthValue))
    
    // Utiliser des propriétés CSS custom au lieu d'inline styles
    this.element.style.setProperty('--progress-width', `${widthPercentage}%`)
    this.element.classList.add('progress-bar-width')
  }

  // Méthode utilitaire pour mettre à jour la largeur depuis d'autres contrôleurs
  setWidth(percentage) {
    this.widthValue = percentage
  }
};
