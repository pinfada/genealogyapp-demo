import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = [ "deathDate" ]

  connect() {
    console.log("Controller > Person_form_Controller : ", this.element.dataset);
    this.toggleDeathDate()
  }

  toggleDeathDate() {
    const aliveCheckbox = document.getElementById('person_alive')
    if (aliveCheckbox.checked) {
      this.deathDateTarget.style.display = 'none'
    } else {
      this.deathDateTarget.style.display = 'block'
    }
  }
};
