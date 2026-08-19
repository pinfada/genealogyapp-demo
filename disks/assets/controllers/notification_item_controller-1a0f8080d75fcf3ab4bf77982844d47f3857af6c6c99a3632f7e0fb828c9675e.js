// app/javascript/controllers/notification_item_controller.js
import { Controller } from "@hotwired/stimulus"
import { chemin } from "chemin"

export default class extends Controller {
  connect() {
    // Initialisation du contrôleur
    // Peut être utilisé pour configurer l'état initial si nécessaire
  }

  markAsRead(event) {
    event.preventDefault()
    
    const notificationId = this.element.dataset.notificationId
    
    fetch(chemin(`/api/notifications/${notificationId}/mark_as_read`), {
      method: "PATCH",
      headers: {
        "X-CSRF-Token": document.querySelector("meta[name='csrf-token']").content,
        "Content-Type": "application/json"
      },
      credentials: "same-origin"
    })
    .then(response => {
      if (response.ok) {
        // Ajouter la classe d'opacité pour indiquer que c'est lu
        this.element.classList.add("opacity-60")
        
        // Supprimer le bouton "Marquer comme lu"
        event.currentTarget.remove()
        
        // Mettre à jour le compteur de notifications
        this.updateNotificationCounter()
      }
    })
    .catch(error => {
      console.error("Erreur lors du marquage de la notification comme lue:", error)
    })
  }
  
  dismiss(event) {
    event.preventDefault()
    
    // Animation de fermeture
    this.element.classList.add("transform", "transition-all", "duration-300", "opacity-0", "scale-95")
    
    // Supprime l'élément après l'animation
    setTimeout(() => {
      this.element.remove()
      
      // Mettre à jour le compteur si c'était une notification non lue
      if (!this.element.classList.contains("opacity-60")) {
        this.updateNotificationCounter()
      }
    }, 300)
  }
  
  showDetails(event) {
    // Si le clic est sur un lien, ne pas interférer
    if (event.target.tagName === 'A') {
      return
    }
    
    // Empêcher l'événement par défaut seulement si ce n'est pas un clic sur un lien
    event.preventDefault()
    
    const notificationId = this.element.dataset.notificationId
    const medicationId = this.element.dataset.medicationId
    
    if (medicationId) {
      // Redirection vers la page d'analyse de risque avec notification_id pour la marquer comme lue
      window.location.href = `/projects/${this.element.dataset.projectId}/people/${this.element.dataset.personId}/current_medications/${medicationId}/risk_analysis?notification_id=${notificationId}`
    }
  }
  
  updateNotificationCounter() {
    const counter = document.querySelector(".notification-counter")
    if (!counter) return
    
    const currentCount = parseInt(counter.textContent)
    if (isNaN(currentCount)) return
    
    if (currentCount > 1) {
      counter.textContent = currentCount - 1
    } else {
      counter.remove()
    }
  }
};
