// app/javascript/controllers/relationship_form_controller.js
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["relationType", "relationGuidance", "guidanceText"]

  connect() {
    this.updateGuidance();
    if (this.hasRelationTypeTarget) {
      this.relationTypeTarget.addEventListener('change', this.updateGuidance.bind(this));
    }
  }

  updateGuidance() {
    if (!this.hasRelationTypeTarget) {
      return;
    }
    
    const selectedType = this.relationTypeTarget.value;
    
    if (!selectedType) {
      if (this.hasRelationGuidanceTarget) {
        this.relationGuidanceTarget.classList.add('hidden');
      }
      return;
    }
    
    if (this.hasRelationGuidanceTarget) {
      this.relationGuidanceTarget.classList.remove('hidden');
    }
    
    if (this.hasGuidanceTextTarget) {
      switch (selectedType) {
        case 'parent_child':
          this.guidanceTextTarget.textContent = "Cette relation indique que la 'Personne source' est le parent de la 'Personne cible'. Utilisée pour définir les relations parents-enfants.";
          break;
        case 'spouse':
          this.guidanceTextTarget.textContent = "Cette relation indique que les deux personnes sont conjoints ou partenaires. Cette relation est bidirectionnelle.";
          break;
        case 'sibling':
          this.guidanceTextTarget.textContent = "Cette relation indique que les deux personnes sont frères/sœurs. Cette relation est bidirectionnelle.";
          break;
        case 'enfants':
          this.guidanceTextTarget.textContent = "Cette relation indique que la 'Personne cible' est l'enfant de la 'Personne source'.";
          break;
        default:
          this.guidanceTextTarget.textContent = "Veuillez sélectionner un type de relation pour obtenir plus d'informations.";
      }
    }
  }
  
  validatePersons() {
    const fromPersonId = this.element.querySelector('#relationship_from_person_id').value;
    const toPersonId = this.element.querySelector('#relationship_to_person_id').value;
    
    if (fromPersonId && toPersonId && fromPersonId === toPersonId) {
      alert("Attention : Vous essayez de créer une relation entre une personne et elle-même. Veuillez sélectionner deux personnes différentes.");
    }
    
    // Vérifier si les deux personnes contiennent des membres privés
    const fromPersonOption = this.element.querySelector(`#relationship_from_person_id option[value="${fromPersonId}"]`);
    const toPersonOption = this.element.querySelector(`#relationship_to_person_id option[value="${toPersonId}"]`);
    
    if (fromPersonOption && toPersonOption) {
      const isFromPrivate = fromPersonOption.textContent.includes('[Privé]');
      const isToPrivate = toPersonOption.textContent.includes('[Privé]');
      
      if (isFromPrivate || isToPrivate) {
        this.showPrivacyWarning();
      } else {
        this.hidePrivacyWarning();
      }
    }
  }

  hidePrivacyWarning() {
    const warningEl = document.getElementById('privacy-warning');
    if (warningEl) {
      warningEl.style.display = 'none';
    }
  }

  showPrivacyWarning() {
    // Créer ou afficher un avertissement de confidentialité
    let warningEl = document.getElementById('privacy-warning');
    if (!warningEl) {
      warningEl = document.createElement('div');
      warningEl.id = 'privacy-warning';
      warningEl.className = 'mt-4 p-3 bg-yellow-50 rounded-md';
      warningEl.innerHTML = `
        <div class="flex">
          <div class="flex-shrink-0">
            <svg class="h-5 w-5 text-yellow-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
          </div>
          <div class="ml-3">
            <h3 class="text-sm font-medium text-yellow-800">Attention à la confidentialité</h3>
            <div class="mt-2 text-sm text-yellow-700">
              <p>
                Au moins une des personnes sélectionnées appartient à un groupe familial privé. 
                Cette relation pourrait révéler des informations confidentielles.
              </p>
            </div>
          </div>
        </div>
      `;
      
      // Insérer l'avertissement avant le bouton de soumission
      const submitButton = this.element.querySelector('input[type="submit"]').parentNode;
      submitButton.parentNode.insertBefore(warningEl, submitButton);
    } else {
      warningEl.style.display = 'block';
    }
  }

};
