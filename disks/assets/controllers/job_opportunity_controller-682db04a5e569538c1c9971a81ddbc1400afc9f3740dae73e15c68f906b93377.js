// app/javascript/controllers/job_opportunity_controller.js
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["form", "companySelect", "newCompanyFields", "visibilityInfo"]
  
  connect() {
    if (this.hasCompanySelectTarget) {
      this.toggleNewCompanyFields()
    }
  }
  
  toggleNewCompanyFields() {
    const selectedValue = this.companySelectTarget.value
    
    if (selectedValue === "new") {
      this.newCompanyFieldsTarget.classList.remove("hidden")
    } else {
      this.newCompanyFieldsTarget.classList.add("hidden")
    }
  }
  
  updateVisibilityInfo() {
    const visibilityValue = this.formTarget.querySelector('input[name="job_opportunity[visibility]"]:checked').value
    
    if (visibilityValue === "family_only") {
      this.visibilityInfoTarget.textContent = "Cette opportunité sera visible uniquement par les membres de votre famille."
    } else {
      this.visibilityInfoTarget.textContent = "Cette opportunité sera visible par votre famille et leur réseau professionnel étendu."
    }
  }
};
