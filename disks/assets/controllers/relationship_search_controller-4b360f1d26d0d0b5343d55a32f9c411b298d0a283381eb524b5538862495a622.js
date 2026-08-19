// app/javascript/controllers/relationship_search_controller.js
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    this.element.addEventListener('input', this.filterTable.bind(this));
  }

  filterTable() {
    const searchTerm = this.element.value.toLowerCase();
    const rows = document.querySelectorAll('.relationship-row');
    
    rows.forEach(row => {
      const relationshipName = row.dataset.relationshipName.toLowerCase();
      if (relationshipName.includes(searchTerm)) {
        row.style.display = '';
      } else {
        row.style.display = 'none';
      }
    });
  }
};
