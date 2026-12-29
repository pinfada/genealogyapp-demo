import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["categoryFilter", "searchInput", "skillOption", "skillCategory", "noResults"]

  connect() {
    this.categoryFilterTarget.addEventListener('change', this.filterByCategory.bind(this))
    this.searchInputTarget.addEventListener('input', this.filterBySearch.bind(this))
    
    // S'assurer que les champs de nouvelle compétence ne sont pas required au chargement
    this.initializeNewSkillFields()
  }
  
  initializeNewSkillFields() {
    const nameField = document.getElementById('new_skill_name')
    const descriptionField = document.getElementById('new_skill_description')
    
    if (nameField && descriptionField) {
      // Les champs sont cachés par défaut, donc pas de validation required
      nameField.removeAttribute('required')
      descriptionField.removeAttribute('required')
    }
  }

  filterByCategory() {
    const selectedCategory = this.categoryFilterTarget.value
    this.filterSkills(selectedCategory, this.searchInputTarget.value)
  }

  filterBySearch() {
    const searchTerm = this.searchInputTarget.value.toLowerCase()
    this.filterSkills(this.categoryFilterTarget.value, searchTerm)
  }

  filterSkills(selectedCategory, searchTerm) {
    let visibleCount = 0
    
    this.skillCategoryTargets.forEach(categoryElement => {
      const category = categoryElement.dataset.category
      let categoryVisible = false
      
      // Check if category should be shown
      const categoryMatches = !selectedCategory || category === selectedCategory
      
      if (categoryMatches) {
        // Filter skills within this category
        const skillOptions = categoryElement.querySelectorAll('.skill-option')
        let categorySkillCount = 0
        
        skillOptions.forEach(skillOption => {
          const skillName = skillOption.dataset.skillName
          const skillMatches = !searchTerm || skillName.includes(searchTerm)
          
          if (skillMatches) {
            skillOption.style.display = 'flex'
            categorySkillCount++
            visibleCount++
          } else {
            skillOption.style.display = 'none'
          }
        })
        
        // Show/hide category based on whether it has visible skills
        if (categorySkillCount > 0) {
          categoryElement.style.display = 'block'
          categoryVisible = true
          
          // Update category count
          const categoryHeader = categoryElement.querySelector('h4')
          const originalText = categoryHeader.textContent.split(' (')[0]
          categoryHeader.textContent = `${originalText} (${categorySkillCount})`
        } else {
          categoryElement.style.display = 'none'
        }
      } else {
        categoryElement.style.display = 'none'
      }
    })
    
    // Show/hide "no results" message
    if (visibleCount === 0) {
      this.noResultsTarget.classList.remove('hidden')
    } else {
      this.noResultsTarget.classList.add('hidden')
    }
    
    // Update total visible count info
    this.updateResultsInfo(visibleCount)
  }
  
  updateResultsInfo(count) {
    const container = document.querySelector('.skills-container')
    let infoElement = container.querySelector('.results-info')
    
    if (!infoElement) {
      infoElement = document.createElement('div')
      infoElement.className = 'results-info text-xs text-gray-500 p-2 bg-gray-50 rounded mb-2'
      container.insertBefore(infoElement, container.firstChild)
    }
    
    if (count > 0) {
      infoElement.textContent = `${count} compétence(s) trouvée(s)`
      infoElement.style.display = 'block'
    } else {
      infoElement.style.display = 'none'
    }
  }
  
  // Clear filters
  clearFilters() {
    this.categoryFilterTarget.value = ''
    this.searchInputTarget.value = ''
    this.filterSkills('', '')
  }
  
  // Toggle new skill form
  toggleNewSkillForm(event) {
    const newSkillForm = document.getElementById('new-skill-form')
    const createNewSkillInput = document.querySelector('input[name="person_skill[create_new_skill]"]')
    const nameField = document.getElementById('new_skill_name')
    const descriptionField = document.getElementById('new_skill_description')
    
    if (event.target.value === 'new_skill' && event.target.checked) {
      newSkillForm.classList.remove('hidden')
      createNewSkillInput.value = '1'
      
      // Activer la validation required pour les champs visibles
      nameField.setAttribute('required', 'required')
      descriptionField.setAttribute('required', 'required')
      
      // Désactiver les autres radio buttons temporairement
      this.element.querySelectorAll('input[name="person_skill[professional_skill_id]"]:not([value="new_skill"])').forEach(radio => {
        radio.disabled = false // On les laisse actifs pour permettre le changement
      })
    } else {
      newSkillForm.classList.add('hidden')
      createNewSkillInput.value = '0'
      
      // Désactiver la validation required pour les champs cachés
      nameField.removeAttribute('required')
      descriptionField.removeAttribute('required')
      
      // Vider les champs pour éviter les conflits
      nameField.value = ''
      descriptionField.value = ''
    }
  }
};
