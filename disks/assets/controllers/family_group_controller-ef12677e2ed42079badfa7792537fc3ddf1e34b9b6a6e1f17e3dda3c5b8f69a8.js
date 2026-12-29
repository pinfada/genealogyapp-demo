// app/javascript/controllers/family_group_controller.js
import { Controller } from "@hotwired/stimulus"
import { chemin } from "chemin"

export default class extends Controller {
  static targets = [
    "modal", "modalContent", "addMembersModal", "memberSearch", 
    "membersList", "selectedMembers", "selectedMembersContainer"
  ]
  
  connect() {
    console.log("Family group controller connected")
    if (this.hasSelectedMembersContainerTarget) {
      this.selectedMembersContainerTarget.style.display = "none"
    }
  }
  
  checkNewFamily(event) {
    const selectedValue = event.target.value
    const newFamilyField = document.getElementById('new-family-field')
    
    if (selectedValue === 'add_new_family') {
      newFamilyField.style.display = 'block'
    } else {
      newFamilyField.style.display = 'none'
    }
  }
  
  updateFamily(event) {
    const nameInput = event.target.value
    // Mise à jour du champ "name" avec la valeur du nouveau groupe
    const nameField = document.querySelector('input[name="family_group[name]"]')
    if (nameField) {
      nameField.value = nameInput
    }
  }
  
  openAddMembersModal() {
    if (this.hasAddMembersModalTarget) {
      this.addMembersModalTarget.classList.remove('hidden')
      this._loadAvailableMembers()
    }
  }
  
  closeAddMembersModal() {
    if (this.hasAddMembersModalTarget) {
      this.addMembersModalTarget.classList.add('hidden')
    }
  }
  
  searchMembers() {
    const searchText = this.memberSearchTarget.value.toLowerCase()
    const memberItems = this.membersListTarget.querySelectorAll('.member-item')
    
    memberItems.forEach(item => {
      const name = item.getAttribute('data-name').toLowerCase()
      if (name.includes(searchText) || searchText === '') {
        item.style.display = 'block'
      } else {
        item.style.display = 'none'
      }
    })
  }
  
  selectMember(event) {
    const memberId = event.currentTarget.getAttribute('data-id')
    const memberName = event.currentTarget.getAttribute('data-name')
    
    // Vérifier si le membre est déjà sélectionné
    const existingMember = this.selectedMembersTarget.querySelector(`[data-id="${memberId}"]`)
    
    if (!existingMember) {
      // Ajouter le membre aux sélectionnés
      const memberElement = document.createElement('div')
      memberElement.classList.add('flex', 'items-center', 'justify-between', 'p-3', 'bg-gray-50', 'rounded-md')
      memberElement.setAttribute('data-id', memberId)
      
      memberElement.innerHTML = `
        <div class="flex items-center">
          <div class="flex-shrink-0 h-8 w-8 rounded-full bg-blue-200 flex items-center justify-center text-blue-600">
            ${memberName.split(' ').map(part => part[0]).join('')}
          </div>
          <div class="ml-3 text-sm font-medium text-gray-900">${memberName}</div>
        </div>
        <div class="ml-3">
          <select class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-1 px-2 text-xs">
            <option value="famille_parent">Parent</option>
            <option value="famille_enfant">Enfant</option>
            <option value="famille_fratrie">Frère/Soeur</option>
            <option value="famille_conjoint">Conjoint(e)</option>
            <option value="famille_grand_parent">Grand-parent</option>
            <option value="famille_petit_enfant">Petit-enfant</option>
            <option value="famille_oncle_tante">Oncle/Tante</option>
            <option value="famille_neveu_niece">Neveu/Nièce</option>
            <option value="famille_cousin">Cousin(e)</option>
            <option value="famille_autre">Autre</option>
          </select>
        </div>
        <button type="button" class="ml-2 text-red-500 hover:text-red-700" data-action="click->family-group#removeMemberFromSelection">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      `
      
      this.selectedMembersTarget.appendChild(memberElement)
      this.selectedMembersContainerTarget.style.display = "block"
    }
  }
  
  removeMemberFromSelection(event) {
    const memberElement = event.currentTarget.closest('[data-id]')
    memberElement.remove()
    
    // Masquer le conteneur si tous les membres ont été supprimés
    if (this.selectedMembersTarget.children.length === 0) {
      this.selectedMembersContainerTarget.style.display = "none"
    }
  }
  
  addMembers() {
    const familyGroupId = this._getFamilyGroupId()
    const selectedMembers = Array.from(this.selectedMembersTarget.children).map(el => {
      return {
        id: el.getAttribute('data-id'),
        relationship: el.querySelector('select').value
      }
    })
    
    if (selectedMembers.length === 0) {
      alert('Veuillez sélectionner au moins un membre.')
      return
    }
    
    // Envoyer les données au serveur via fetch API
    fetch(chemin(`/projects/${this._getProjectId()}/family_groups/add_members`), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': this._getCSRFToken()
      },
      body: JSON.stringify({
        family_group_id: familyGroupId,
        members: selectedMembers
      })
    })
    .then(response => {
      if (response.ok) {
        // Recharger la page pour afficher les nouveaux membres
        window.location.reload()
      } else {
        throw new Error('Erreur lors de lajout des membres')
      }
    })
    .catch(error => {
      console.error('Erreur:', error)
      alert('Une erreur est survenue lors de lajout des membres.')
    })
  }
  
  removeMember(event) {
    if (!confirm('Êtes-vous sûr de vouloir retirer ce membre du groupe ?')) {
      return
    }
    
    const personId = event.currentTarget.getAttribute('data-family-group-person-id')
    const familyGroupId = this._getFamilyGroupId()
    
    // Envoyer la requête pour supprimer le membre
    fetch(chemin(`/projects/${this._getProjectId()}/family_groups/${familyGroupId}/remove_member`), {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': this._getCSRFToken()
      },
      body: JSON.stringify({
        person_id: personId
      })
    })
    .then(response => {
      if (response.ok) {
        // Recharger la page
        window.location.reload()
      } else {
        throw new Error('Erreur lors de la suppression du membre')
      }
    })
    .catch(error => {
      console.error('Erreur:', error)
      alert('Une erreur est survenue lors de la suppression du membre.')
    })
  }
  
  // Méthodes privées (utilitaires)
  _loadAvailableMembers() {
    // Charger la liste des personnes disponibles à ajouter au groupe
    fetch(chemin(`/projects/${this._getProjectId()}/people.json`))
      .then(response => response.json())
      .then(data => {
        this.membersListTarget.innerHTML = ''
        
        if (data.length === 0) {
          this.membersListTarget.innerHTML = `
            <div class="text-center py-4">
              <p class="text-gray-500">Aucune personne disponible</p>
            </div>
          `
          return
        }
        
        data.forEach(person => {
          // Vérifier si la personne est déjà dans le groupe
          const isAlreadyMember = this._isPersonInGroup(person.id)
          
          if (!isAlreadyMember) {
            const element = document.createElement('div')
            element.classList.add('member-item', 'p-3', 'hover:bg-gray-50', 'cursor-pointer', 'rounded-md', 'flex', 'items-center')
            element.setAttribute('data-id', person.id)
            element.setAttribute('data-name', `${person.first_name} ${person.last_name}`)
            element.setAttribute('data-action', 'click->family-group#selectMember')
            
            element.innerHTML = `
              <div class="flex-shrink-0 h-10 w-10 rounded-full bg-blue-200 flex items-center justify-center text-blue-600">
                ${person.first_name[0]}${person.last_name[0]}
              </div>
              <div class="ml-3">
                <div class="text-sm font-medium text-gray-900">${person.first_name} ${person.last_name}</div>
                <div class="text-xs text-gray-500">${this._formatDate(person.birth_date)}</div>
              </div>
            `
            
            this.membersListTarget.appendChild(element)
          }
        })
      })
      .catch(error => {
        console.error('Erreur:', error)
        this.membersListTarget.innerHTML = `
          <div class="text-center py-4">
            <p class="text-red-500">Erreur lors du chargement des personnes</p>
          </div>
        `
      })
  }
  
  _isPersonInGroup(personId) {
    // Cette méthode devrait vérifier si la personne est déjà dans le groupe
    // À implémenter selon votre structure de données
    return false
  }
  
  _formatDate(dateString) {
    if (!dateString) return 'Date inconnue'
    
    const date = new Date(dateString)
    return date.toLocaleDateString('fr-FR')
  }
  
  _getProjectId() {
    // Récupérer l'ID du projet depuis l'URL
    const urlParts = window.location.pathname.split('/')
    const projectIndex = urlParts.findIndex(part => part === 'projects')
    return urlParts[projectIndex + 1]
  }
  
  _getFamilyGroupId() {
    // Récupérer l'ID du groupe familial depuis l'URL
    const urlParts = window.location.pathname.split('/')
    const familyGroupsIndex = urlParts.findIndex(part => part === 'family_groups')
    return urlParts[familyGroupsIndex + 1]
  }
  
  _getCSRFToken() {
    return document.querySelector('meta[name="csrf-token"]').getAttribute('content')
  }
};
