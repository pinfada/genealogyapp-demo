import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["skillsTable"]

  connect() {
    console.log("Skill Filter Controller connected");
  }

  filterByCategory(event) {
    const selectedCategory = event.target.value;
    const rows = this.skillsTableTarget.querySelectorAll('.skill-row');

    rows.forEach(row => {
      const rowCategory = row.dataset.category;
      
      if (selectedCategory === '' || rowCategory === selectedCategory) {
        row.style.display = '';
      } else {
        row.style.display = 'none';
      }
    });
  }
};
