// app/javascript/controllers/medication_sharing_controller.js
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["quantityInput", "shareableCheckbox", "expirationDate", "saveButton"]
  
  connect() {
    this.updateButtonState()
  }
  
  toggleSharability(event) {
    if (event.target.checked) {
      // Si on active le partage, vérifier que la quantité est spécifiée
      if (this.hasQuantityInputTarget && !this.quantityInputTarget.value) {
        this.quantityInputTarget.classList.add("border-red-500", "focus:ring-red-500")
        
        // Ajouter un message d'avertissement
        if (!this.messageElement) {
          this.messageElement = document.createElement("p")
          this.messageElement.classList.add("mt-1", "text-sm", "text-red-600")
          this.messageElement.textContent = "Veuillez spécifier une quantité pour partager ce médicament"
          this.quantityInputTarget.parentNode.appendChild(this.messageElement)
        }
      }
    } else {
      // Si on désactive le partage, retirer les éventuelles erreurs
      if (this.hasQuantityInputTarget) {
        this.quantityInputTarget.classList.remove("border-red-500", "focus:ring-red-500")
        
        if (this.messageElement) {
          this.messageElement.remove()
          this.messageElement = null
        }
      }
    }
    
    this.updateButtonState()
  }
  
  updateQuantity() {
    if (this.hasShareableCheckboxTarget && this.shareableCheckboxTarget.checked) {
      if (this.hasQuantityInputTarget && !this.quantityInputTarget.value) {
        this.quantityInputTarget.classList.add("border-red-500", "focus:ring-red-500")
        
        if (!this.messageElement) {
          this.messageElement = document.createElement("p")
          this.messageElement.classList.add("mt-1", "text-sm", "text-red-600")
          this.messageElement.textContent = "Veuillez spécifier une quantité pour partager ce médicament"
          this.quantityInputTarget.parentNode.appendChild(this.messageElement)
        }
      } else {
        this.quantityInputTarget.classList.remove("border-red-500", "focus:ring-red-500")
        
        if (this.messageElement) {
          this.messageElement.remove()
          this.messageElement = null
        }
      }
    }
    
    this.updateButtonState()
  }
  
  updateButtonState() {
    // Le bouton de sauvegarde est désactivé si :
    // - Le médicament est marqué comme partageable mais la quantité n'est pas spécifiée
    if (this.hasSaveButtonTarget && this.hasShareableCheckboxTarget && this.hasQuantityInputTarget) {
      if (this.shareableCheckboxTarget.checked && !this.quantityInputTarget.value) {
        this.saveButtonTarget.disabled = true
        this.saveButtonTarget.classList.add("opacity-50", "cursor-not-allowed")
      } else {
        this.saveButtonTarget.disabled = false
        this.saveButtonTarget.classList.remove("opacity-50", "cursor-not-allowed")
      }
    }
  }
};
