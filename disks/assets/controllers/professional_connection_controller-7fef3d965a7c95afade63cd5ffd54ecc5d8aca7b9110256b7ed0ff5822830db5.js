// app/javascript/controllers/professional_connection_controller.js
import { Controller } from "@hotwired/stimulus"
import { chemin } from "chemin"

export default class extends Controller {
  static targets = ["connectorSelect", "targetSelect", "targetInfo"]
  
  connect() {
    if (this.hasConnectorSelectTarget) {
      this.updateTargetOptions()
    }
  }
  
  updateTargetOptions() {
    const connectorId = this.connectorSelectTarget.value
    
    if (!connectorId) {
      this.targetSelectTarget.innerHTML = '<option value="">Sélectionnez d\'abord un connecteur</option>'
      return
    }
    
    fetch(chemin(`/projects/${this.data.get("projectId")}/people/${connectorId}/network_contacts`))
      .then(response => response.json())
      .then(data => {
        this.targetSelectTarget.innerHTML = `
          <option value="">Sélectionnez une personne cible</option>
          ${data.contacts.map(contact => 
            `<option value="${contact.id}" data-profile="${encodeURIComponent(JSON.stringify(contact))}">
              ${contact.full_name} (${contact.current_company || 'Aucune entreprise actuelle'})
            </option>`
          ).join('')}
        `
      })
  }
  
  showTargetInfo() {
    const selectedOption = this.targetSelectTarget.options[this.targetSelectTarget.selectedIndex]
    
    if (!selectedOption || !selectedOption.value) {
      this.targetInfoTarget.innerHTML = ''
      return
    }
    
    const contactData = JSON.parse(decodeURIComponent(selectedOption.dataset.profile))
    
    this.targetInfoTarget.innerHTML = `
      <div class="mt-4 p-3 bg-gray-50 rounded-lg">
        <h4 class="font-medium text-lg">${contactData.full_name}</h4>
        
        ${contactData.current_position ? 
          `<p class="text-gray-700">${contactData.current_position} - ${contactData.current_company}</p>` : 
          ''}
        
        ${contactData.connection_strength ? 
          `<div class="mt-2">
            <span class="text-sm text-gray-600">Force de la connexion: </span>
            <span class="font-medium ${this.getConnectionStrengthColor(contactData.connection_strength)}">
              ${this.getConnectionStrengthLabel(contactData.connection_strength)}
            </span>
          </div>` : 
          ''}
        
        ${contactData.common_connections ? 
          `<div class="mt-1 text-sm text-gray-600">
            ${contactData.common_connections} connexion${contactData.common_connections > 1 ? 's' : ''} en commun
          </div>` : 
          ''}
        
        <div class="mt-3">
          <p class="text-sm text-gray-500">
            Cette personne est dans le réseau professionnel de votre connecteur, mais pas dans votre projet familial actuel.
          </p>
        </div>
      </div>
    `
  }
  
  getConnectionStrengthLabel(strength) {
    const labels = {
      1: 'Faible',
      2: 'Modérée',
      3: 'Forte',
      4: 'Très forte'
    }
    return labels[strength] || 'Inconnue'
  }
  
  getConnectionStrengthColor(strength) {
    const colors = {
      1: 'text-yellow-600',
      2: 'text-blue-600',
      3: 'text-green-600',
      4: 'text-purple-600'
    }
    return colors[strength] || 'text-gray-600'
  }
};
