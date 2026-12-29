// Contrôleur Stimulus pour la carte des origines
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["container"]
  
  connect() {
    // Récupérer les données depuis les attributs data
    const originsData = this.getOriginsData()
    
    if (originsData && Object.keys(originsData).length > 0) {
      this.renderMap(originsData)
    } else {
      this.renderEmptyState()
    }
  }
  
  getOriginsData() {
    // Essayer de récupérer les données depuis différentes sources
    const scriptTag = document.querySelector('script[type="application/json"][data-origins]')
    if (scriptTag) {
      return JSON.parse(scriptTag.textContent)
    }
    
    // Fallback: récupérer depuis une variable globale si elle existe
    if (window.originsData) {
      return window.originsData
    }
    
    return null
  }
  
  renderMap(data) {
    const totalPeople = Object.values(data).reduce((sum, stats) => sum + stats.count, 0)
    const totalCountries = Object.keys(data).length
    const totalCities = Object.values(data).reduce((sum, stats) => sum + Object.keys(stats.cities).length, 0)
    
    // Couleurs pour les pays
    const colors = [
      '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
      '#06B6D4', '#84CC16', '#F97316', '#EC4899', '#6B7280'
    ]
    
    const mapHTML = `
      <div class="flex flex-col items-center justify-center h-full p-6">
        <div class="text-center mb-8">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-16 w-16 text-blue-500 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
          </svg>
          <h3 class="text-xl font-bold text-gray-900 mb-2">Répartition géographique</h3>
          <p class="text-gray-600">${totalPeople} personnes • ${totalCountries} pays • ${totalCities} villes</p>
        </div>
        
        <div class="w-full max-w-4xl">
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            ${Object.entries(data).map(([country, stats], index) => `
              <div class="bg-white p-4 rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow duration-200" 
                   data-country="${country}" 
                   data-action="click->origins-map#showCountryDetails">
                <div class="flex justify-between items-center mb-3">
                  <h4 class="font-medium text-gray-900 flex items-center">
                    <div class="w-4 h-4 rounded-full mr-2" style="background-color: ${colors[index % colors.length]}"></div>
                    ${country}
                  </h4>
                  <span class="text-sm font-bold text-blue-600">${stats.count}</span>
                </div>
                
                <div class="space-y-2">
                  <div class="w-full bg-gray-200 rounded-full h-2">
                    <div class="bg-blue-600 h-2 rounded-full transition-all duration-300" style="width: ${stats.percentage}%"></div>
                  </div>
                  
                  <div class="flex justify-between items-center text-xs text-gray-500">
                    <span>${stats.percentage}% du total</span>
                    <span>${Object.keys(stats.cities).length} villes</span>
                  </div>
                  
                  <div class="flex justify-between items-center text-xs">
                    <span class="text-blue-600">♂ ${stats.gender_distribution.male}</span>
                    <span class="text-pink-600">♀ ${stats.gender_distribution.female}</span>
                    ${stats.gender_distribution.unknown > 0 ? `<span class="text-gray-500">? ${stats.gender_distribution.unknown}</span>` : ''}
                  </div>
                  
                  ${stats.most_common_generation ? `
                    <div class="text-xs text-gray-600">
                      Génération: ${stats.most_common_generation}
                    </div>
                  ` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `
    
    this.element.innerHTML = mapHTML
    
    // Ajouter l'animation d'entrée
    this.animateEntrance()
  }
  
  renderEmptyState() {
    const emptyStateHTML = `
      <div class="flex flex-col items-center justify-center h-full text-gray-500 p-8">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-16 w-16 text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
        </svg>
        <h3 class="text-lg font-medium mb-2">Aucune donnée d'origine</h3>
        <p class="text-center text-sm">Ajoutez des lieux de naissance aux membres de votre famille pour voir la répartition géographique.</p>
      </div>
    `
    
    this.element.innerHTML = emptyStateHTML
  }
  
  animateEntrance() {
    const cards = this.element.querySelectorAll('[data-country]')
    
    cards.forEach((card, index) => {
      card.style.opacity = '0'
      card.style.transform = 'translateY(20px)'
      
      setTimeout(() => {
        card.style.transition = 'opacity 0.5s ease-out, transform 0.5s ease-out'
        card.style.opacity = '1'
        card.style.transform = 'translateY(0)'
      }, index * 100)
    })
  }
  
  showCountryDetails(event) {
    const countryCard = event.currentTarget
    const countryName = countryCard.dataset.country
    
    // Créer une modal ou un panneau détaillé
    this.createDetailModal(countryName)
  }
  
  createDetailModal(countryName) {
    // Récupérer les données du pays
    const originsData = this.getOriginsData()
    const countryData = originsData[countryName]
    
    if (!countryData) return
    
    const modal = document.createElement('div')
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4'
    
    const modalContent = `
      <div class="bg-white rounded-xl max-w-2xl w-full max-h-[80vh] overflow-y-auto">
        <div class="p-6 border-b border-gray-200">
          <div class="flex justify-between items-center">
            <h3 class="text-xl font-bold text-gray-900">${countryName}</h3>
            <button data-action="click->origins-map#closeModal" class="text-gray-400 hover:text-gray-600">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
              </svg>
            </button>
          </div>
        </div>
        
        <div class="p-6">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div class="bg-gray-50 p-4 rounded-lg">
              <h4 class="font-medium text-gray-900 mb-2">Statistiques générales</h4>
              <div class="space-y-2 text-sm">
                <div class="flex justify-between">
                  <span>Nombre de personnes:</span>
                  <span class="font-medium">${countryData.count}</span>
                </div>
                <div class="flex justify-between">
                  <span>Pourcentage du total:</span>
                  <span class="font-medium">${countryData.percentage}%</span>
                </div>
                <div class="flex justify-between">
                  <span>Nombre de villes:</span>
                  <span class="font-medium">${Object.keys(countryData.cities).length}</span>
                </div>
              </div>
            </div>
            
            <div class="bg-gray-50 p-4 rounded-lg">
              <h4 class="font-medium text-gray-900 mb-2">Répartition par genre</h4>
              <div class="space-y-2 text-sm">
                <div class="flex justify-between">
                  <span class="text-blue-600">♂ Hommes:</span>
                  <span class="font-medium">${countryData.gender_distribution.male}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-pink-600">♀ Femmes:</span>
                  <span class="font-medium">${countryData.gender_distribution.female}</span>
                </div>
                ${countryData.gender_distribution.unknown > 0 ? `
                  <div class="flex justify-between">
                    <span class="text-gray-500">? Inconnu:</span>
                    <span class="font-medium">${countryData.gender_distribution.unknown}</span>
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
          
          <div>
            <h4 class="font-medium text-gray-900 mb-4">Villes représentées</h4>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              ${Object.entries(countryData.cities).map(([city, people]) => `
                <div class="border border-gray-200 rounded-lg p-4">
                  <div class="flex justify-between items-center mb-2">
                    <h5 class="font-medium text-gray-900">${city}</h5>
                    <span class="text-sm text-gray-500">${people.length} personnes</span>
                  </div>
                  <div class="flex flex-wrap gap-1">
                    ${people.slice(0, 6).map(person => `
                      <span class="inline-block px-2 py-1 bg-gray-100 text-xs rounded-full">
                        ${person.first_name} ${person.last_name}
                      </span>
                    `).join('')}
                    ${people.length > 6 ? `
                      <span class="inline-block px-2 py-1 bg-gray-200 text-xs rounded-full">
                        +${people.length - 6} autres
                      </span>
                    ` : ''}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `
    
    modal.innerHTML = modalContent
    document.body.appendChild(modal)
    
    // Ajouter l'animation d'entrée
    modal.style.opacity = '0'
    setTimeout(() => {
      modal.style.transition = 'opacity 0.3s ease-out'
      modal.style.opacity = '1'
    }, 10)
    
    // Fermer en cliquant en dehors
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        this.closeModal({ currentTarget: modal })
      }
    })
  }
  
  closeModal(event) {
    const modal = event.currentTarget.closest('.fixed')
    if (modal) {
      modal.style.opacity = '0'
      setTimeout(() => {
        modal.remove()
      }, 300)
    }
  }
};
