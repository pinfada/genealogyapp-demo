import { Controller } from "@hotwired/stimulus"
import { chemin } from "chemin"

export default class extends Controller {
  static targets = ["company", "modal", "modalTitle", "modalContent"]

  connect() {
    console.log("Company Controller connected");
    // Ne vérifier checkNewCompany que si le target existe
    if (this.hasCompanyTarget) {
      this.checkNewCompany()
    }
  }

  checkNewCompany() {
    if (this.hasCompanyTarget) {
      const companySelect = this.companyTarget;
      if (companySelect && companySelect.value === 'add_new_company') {
        window.location.href = '/companies/new'
      }
    }
  }

  showMembers(event) {
    event.preventDefault();
    const companyId = event.currentTarget.dataset.companyId;
    const companyName = event.currentTarget.closest('tr').querySelector('td:first-child .font-medium').textContent;
    
    // Afficher le modal
    this.modalTarget.classList.remove('hidden');
    this.modalTitleTarget.textContent = `Membres de ${companyName}`;
    
    // Charger le contenu
    this.loadCompanyMembers(companyId);
  }

  hideModal() {
    this.modalTarget.classList.add('hidden');
    this.modalContentTarget.innerHTML = '';
  }

  async loadCompanyMembers(companyId) {
    try {
      this.modalContentTarget.innerHTML = '<div class="flex justify-center py-8"><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div></div>';
      
      // Obtenir l'ID du projet depuis l'URL ou un data attribute
      const projectId = document.querySelector('[data-project-id]')?.dataset.projectId || 
                       window.location.pathname.match(/projects\/(\d+)/)?.[1];
      
      if (!projectId) {
        throw new Error('Project ID not found');
      }
      
      const response = await fetch(chemin(`/projects/${projectId}/professional_network/company_presence/${companyId}/members`));
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      this.displayMembers(data);
      
    } catch (error) {
      console.error('Error loading company members:', error);
      this.modalContentTarget.innerHTML = `
        <div class="text-center py-8">
          <p class="text-red-600 mb-4">Erreur lors du chargement des membres</p>
          <button type="button" class="text-blue-600 hover:underline" data-action="click->company#hideModal">
            Fermer
          </button>
        </div>
      `;
    }
  }

  displayMembers(members) {
    if (!members || members.length === 0) {
      this.modalContentTarget.innerHTML = '<p class="text-gray-500 text-center py-8">Aucun membre trouvé pour cette entreprise.</p>';
      return;
    }

    const membersHtml = members.map(member => `
      <div class="border-b border-gray-200 py-4 last:border-b-0">
        <div class="flex justify-between items-start">
          <div>
            <h4 class="font-medium text-gray-900">${member.name}</h4>
            <p class="text-sm text-gray-600">${member.position || 'Poste non spécifié'}</p>
            <div class="mt-1">
              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${member.current ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}">
                ${member.current ? 'Actuel' : 'Ancien'}
              </span>
            </div>
          </div>
          <div class="text-right text-sm text-gray-500">
            ${member.start_date ? `Début: ${member.start_date}` : ''}
            ${member.end_date ? `<br>Fin: ${member.end_date}` : ''}
          </div>
        </div>
      </div>
    `).join('');

    this.modalContentTarget.innerHTML = `
      <div class="space-y-0">
        ${membersHtml}
      </div>
    `;
  }
};
