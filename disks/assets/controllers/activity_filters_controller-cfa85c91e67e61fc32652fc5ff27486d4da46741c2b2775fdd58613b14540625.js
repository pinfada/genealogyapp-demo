import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["projectFilter", "actionFilter", "periodFilter", "perPageFilter", "resultCount"]
  
  connect() {
    console.log("Activity filters controller connected")
    this.timelineController = this.getTimelineController()
  }
  
  getTimelineController() {
    const timelineElement = document.querySelector('[data-controller*="activity-timeline"]')
    if (timelineElement) {
      return this.application.getControllerForElementAndIdentifier(timelineElement, "activity-timeline")
    }
    return null
  }
  
  applyFilters() {
    const filters = this.getFilters()
    console.log("Applying filters:", filters)
    
    if (this.timelineController) {
      this.timelineController.applyFilters(filters)
    }
  }
  
  resetFilters() {
    // Reset all filter values
    this.projectFilterTarget.value = ""
    this.actionFilterTarget.value = ""
    this.periodFilterTarget.value = ""
    this.perPageFilterTarget.value = "50"
    
    // Apply empty filters
    this.applyFilters()
  }
  
  refreshData() {
    if (this.timelineController) {
      this.timelineController.refresh()
    }
  }
  
  getFilters() {
    return {
      project_id: this.projectFilterTarget.value,
      action_types: this.actionFilterTarget.value ? [this.actionFilterTarget.value] : null,
      period: this.periodFilterTarget.value,
      per_page: parseInt(this.perPageFilterTarget.value) || 50
    }
  }
  
  updateResultCount(count, total) {
    if (this.hasResultCountTarget) {
      if (count === total) {
        this.resultCountTarget.textContent = `${count} résultat${count > 1 ? 's' : ''}`
      } else {
        this.resultCountTarget.textContent = `${count} sur ${total} résultat${total > 1 ? 's' : ''}`
      }
    }
  }
};
